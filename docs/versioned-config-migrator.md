---
title: 版本化配置迁移器（Versioned Config Migrator）最佳实践
summary: 用独立的 schemaVersion 迁移链、原子落盘与 Git Tag 历史样本回放，解耦跨版本配置升级与昂贵的多容器 E2E 验收矩阵。
category: 架构实践
tags:
  - 配置迁移
  - schemaVersion
  - Fail-Closed
  - 测试策略
relatedPrinciples:
  - preserve-original-on-migration-failure
relatedSkills:
  - config-migration-review
updatedAt: 2026-12-31
---

面向持续演进的插件、CLI、桌面端或 Monorepo 应用：如何用极小的通用基础设施管理本地 JSON 配置文件的跨版本升级，并把“历史版本升级兼容验证”从昂贵的多容器 E2E 矩阵收窄为毫秒级的自动化回放测试。

---

## 1. 背景与痛点

应用发布几个版本之后，本地持久化配置（如 `settings.json`、`profile.json`）通常会遇到两个典型问题：

1. **兼容逻辑散落在业务启动流程里**
   字段重命名、废弃开关裁剪、脏数据清洗、默认值修补分散在启动入口、管理器与读写辅助函数中。每次发版都要人工回忆历史包袱，且无法确认某段兼容代码什么时候才能安全删除。
2. **多版本升级验收矩阵随版本数线性膨胀**
   每次发版为了验证“旧版用户原地升级不炸”，不得不拉起多个历史版本的容器或测试环境做手工/E2E 升级矩阵。版本越多，维护与回归成本越高。

核心解法是把**“配置数据结构升级”**从集成测试里剥离出来：将其沉淀为确定性的纯函数迁移链 + 自动化历史样本回放测试。

---

## 2. 架构分层与边界

按开闭原则（对新增消费方开放、对核心引擎修改关闭），将迁移基础设施拆成三个独立层次，并用不同的模块子入口隔离运行时与测试态依赖：

```text
packages/migrator/          # Monorepo 内部通用包
├── index                   # 纯核心引擎：无文件系统、无宿主依赖
├── json-file               # 单写者 JSON 文件适配器：原子写入、权限与冲突检查
└── testing                 # 历史样本读取器：仅测试态引入，支持读取 Git Tag 快照

<consumer-module>/          # 各业务模块 / 插件（完全自治）
├── settings/
│   ├── 001-unversioned.ts  # 按格式版本递增的纯函数迁移步骤
│   └── index.ts            # 终态 Schema、迁移注册表与对外读写入口
└── test/
    ├── fixtures/
    │   ├── current.json    # 当前格式的合成脱敏样本（随 Git Tag 自动冻结）
    │   └── legacy-*.json   # 引入规范前的早期历史样本
    └── settings-migrations.test.ts
```

### 明确划定的适用边界

- **管什么**：小型、单写者、需要跨版本演进的本地 JSON 文档。
- **不管什么**：
  - **关系型数据库**：继续使用成熟的数据库迁移工具（如 SQL / ORM migrations），不重复造轮子。
  - **派生状态与缓存**：如注册表条目、索引缓存、运行时拉起的子进程或外部凭据对账，应在配置加载并迁移成功**之后**由业务层按新配置重新对账生成，而不是去迁移旧缓存。
  - **并发多写者文件**：单文件适配器面向单写者场景，并发写需要外部锁或改用数据库。

---

## 3. 核心设计取舍（Trade-offs）

以下是落地这套架构时最关键的六个工程取舍。

### 取舍 1：Monorepo 私有共享包 vs. 写死业务 vs. 独立公共 npm 包

- **放弃写死在单个业务模块里**：一旦出现第二个插件或子模块，就会复制出多套版本检查、原子落盘和回放逻辑，最终行为漂移。
- **放弃一上来就发独立公共包**：早期接口仍在打磨，过早独立发包会带来额外的版本协调与破坏性变更负担。
- **最终选择**：先作为 Monorepo 内的私有 workspace 包，由第一个业务模块接入验证边界；公共引擎只负责“顺序执行、校验、原子持久化、样本回放”，不感知任何业务字段或宿主 API。

### 取舍 2：`schemaVersion`（数据格式版本）与发版 SemVer 彻底解耦

- **痛点**：真实研发中经常存在维护分支（例如在 `0.2.x` 维护线发补丁，同时主线在开发 `0.3.0`）。如果拿应用发版号（SemVer）当迁移标识，维护分支发版会直接打乱线性迁移顺序。
- **最终选择**：
  - 使用独立、严格连续递增的非负整数作为 `schemaVersion`（`0, 1, 2, ...`）；缺少 `schemaVersion` 字段的旧文件视为版本 `0`。
  - 根节点 `schemaVersion` 字段由 Migrator 独占管理，业务 Schema 本身不得声明或篡改该字段。
  - 只有数据结构发生不兼容变化时才追加下一个整数步骤（`to: N`）；普通功能或 Bugfix 发版不递增 `schemaVersion`。

### 取舍 3：迁移步骤强制“纯函数 + 同步 + 副本执行”

- **放弃异步与副作用迁移**：如果允许在 `up()` 里读环境变量、查文件系统、调凭据服务或发网络请求，迁移就会变得不可重放、无法在离线 CI 中确定性验证，且中途失败容易留下半残状态。
- **最终选择**：
  - 迁移链在 `structuredClone(payload)` 副本上**同步**顺序执行，每一步只做纯 JSON 对象变换并返回普通对象。
  - 只有**整条迁移链跑完且通过终态 Schema 校验**之后，才一次性落盘。
  - 环境默认值注入、凭据校验、派生资源同步等有副作用的工作，一律推迟到加载成功后的业务初始化阶段。

### 取舍 4：Fail-Closed（宁可显式报错，绝不静默覆盖用户数据）

- **典型风险场景**：
  - **版本降级**：磁盘上的 `schemaVersion` 大于当前代码支持的最新版本；
  - **文件损坏 / 非法 JSON / 迁移或校验失败**；
  - **外部并发修改**：进程内存持有旧快照期间，磁盘文件已被其他进程或用户手动修改。
- **最终选择**：
  - 上述所有异常场景一律**拒绝写入、保留原文件、向上抛错**，严禁“捕获异常后用默认配置重写覆盖”。
  - 错误信息做**脱敏处理**：校验库（如 Zod）和 `JSON.parse` 的原生报错常携带敏感配置原文，核心引擎与解码器统一截断/改写为结构化摘要错误（如 `Invalid JSON`、`Invalid data for schema version N`），防止私密配置进入日志。

### 取舍 5：按需落盘与原子写入

- **无文件不主动创建**：配置文件不存在时，打开操作返回 `initial: undefined`，直到用户真正发生保存行为才创建文件，避免纯只读/探测场景污染用户目录。
- **无变更不重写**：当前版本配置加载后若未触发迁移，或保存内容与磁盘原文一致，跳过写盘。
- **原子替换与最小权限**：写入走临时文件 + 原子 rename（如 `write-file-atomic`），文件权限默认 `0600`；仅在明确独占目录时将父目录设为 `0700`，避免误改共享目录权限。

### 取舍 6：用「合成 `current.json` + Git Release Tag」沉淀历史样本

- **痛点**：要求开发者每次发版手动复制一份 `v0.x.y.json` 极易遗忘；而直接拷贝真实用户配置又存在泄露凭据与隐私的风险。
- **最终选择**：
  - 每个消费方在测试目录维护一份**合成的、脱敏的 `current.json`**，在修改数据格式时同步更新它。
  - 每次打 Git Release Tag（`v*`）时，Git 天然冻结了该版本对应的 `current.json`（包括维护分支发版）。
  - 测试辅助函数（`/testing`）在 CI 中读取目录内的静态样本（覆盖引入规范前的早期版本），并在开启 Tag 回放时自动执行 `git show <tag>:./current.json`，对所有历史版本执行统一回归：
    1. `current.json` 加载时必须满足 `changed === false`（最新样本零迁移）；
    2. 每个历史版本样本经当前 Migrator 升级后必须通过 Schema 校验并满足业务不变量（如权限不意外扩大、关键配置不丢失）；
    3. 对迁移后的文件执行二次加载，必须满足**幂等性**（不触发二次写入）。

---

## 4. 最小接口参考

### 核心引擎（无副作用、可适配任意存储）

```ts
export interface Migration {
  readonly to: number;
  up(data: Record<string, unknown>): object;
}

export interface Migrator<T extends object> {
  readonly version: number;
  migrate(document: unknown): { data: T; changed: boolean };
  encode(data: T): T & { schemaVersion: number };
}
```

校验器不绑定具体库，只要提供同步的 `{ parse(input: unknown): T }` 即可（如 Zod `z.strictObject(...)`），且终态校验器必须能接受自身 `JSON.stringify` 再 `JSON.parse` 后的输出。

### 单写者 JSON 文件适配器

```ts
const plan = createMigrator({
  schema: z.strictObject({
    name: z.string(),
    enabled: z.boolean(),
  }),
  migrations: [
    {
      to: 1,
      up: (old) => ({
        name: typeof old.label === "string" ? old.label : "default",
        enabled: old.enabled !== false,
      }),
    },
  ],
});

const file = openJsonFile(settingsPath, plan, { privateDirectory: true });
const settings = file.initial ?? { name: "default", enabled: true };
file.save({ ...settings, enabled: false });
```

### 历史样本回放测试

```ts
const fixtures = releaseFixtures(fixturesDir, {
  includeTags: process.env.MIGRATOR_TAGS === "1",
});

for (const [label, rawJson] of fixtures) {
  // 1. 写入临时文件，首次打开完成迁移
  // 2. 断言 current.json 不触发重写；历史版本保留业务不变量
  // 3. 再次打开同一文件，断言幂等（文件 mtime/内容零变化）
}
```

---

## 5. 验收矩阵的收窄策略

引入版本化 Migrator 与历史快照回放后，可以将发版验证清晰拆分为两层，大幅降低重复测试成本：

| 验证维度 | 推荐验证方式 | 频率 |
|---|---|---|
| 历史配置原地升级 | Migrator + `releaseFixtures`（含 Git Tags） | 每次 PR / CI（毫秒级） |
| 跨多版本跳级升级 | 迁移链顺序回放单测 | 每次 PR / CI |
| 重复加载 / 升级幂等性 | 同一文件二次加载零写盘断言 | 每次 PR / CI |
| 降级保护与脏文件兜底 | 未来 `schemaVersion` / 非法 JSON Fail-Closed 单测 | 每次 PR / CI |
| 宿主运行时兼容 | 最低支持版本 + 最新版本容器实测 | 发版前 / 宿主升级时 |
| 跨版本网络协议互联 | 新旧服务端与客户端互通集成测试 | 通信协议变更时 |

---

## 6. 落地检查清单

- [ ] 新增格式变更时，只追加下一个连续整数的 migration，不修改历史步骤的输入语义。
- [ ] 同步更新脱敏的 `current.json`，禁止拷贝真实生产配置作为测试样本。
- [ ] CI 检出完整 Git Tags（如 `fetch-depth: 0`）并开启 Tag 回放开关，确保覆盖主线与维护分支的所有已发布格式。
- [ ] 业务层对加载失败保持可见（提示用户修复或备份），禁止静默重置配置。
