---
title: 结构化错误码与前端渐进式错误披露
summary: 服务端返回稳定的错误码和诊断信息。前端先用用户的语言说明出错原因和下一步操作，需要排查时再展开技术细节。
category: 架构实践
tags:
  - 错误处理
  - 结构化错误码
  - 渐进式披露
  - i18n
  - 全栈架构
relatedSkills:
  - error-handling-review
updatedAt: 2026-12-31
---

用户上传了一个 12 MB 的文件，服务端限制为 10 MB。此时一句「上传失败，请重试」只会让用户再次碰壁。更有用的提示是「文件超过 10 MB，请压缩后再上传」。

**先告诉用户发生了什么、下一步能做什么**。如果还有可供排查的请求 ID、状态码等信息，再提供默认折叠的「查看详情」。如果详情只是重复提示，就省去这个入口。

---

## 1. 背景与痛点

在实际工程中，全栈错误处理最容易滑向两个极端：

1. **直接透传原始报错**
   把 HTTP 4xx/5xx JSON、底层异常码或堆栈原文直接甩到界面上——普通用户完全看不懂，无法按界面语言做本地化，也容易造成体验恐慌。
2. **过度吞掉原始信息**
   统一兜底成一句「操作失败，请重试」——一旦出现真实故障，用户提反馈拿不到上下文，开发者排查线上问题也无从下手。

核心解法是「**结构化分级 + 渐进式披露（Progressive Disclosure）**」：

- **服务端**只负责输出稳定的机器可读错误码与参数（`code + params`），以及面向日志与排障的原始诊断文本；
- **前端**负责将错误转译为符合当前界面语言、带明确行动指引的一句话摘要；
- 界面默认只展示易懂摘要，仅在原始信息确实提供增量排障价值时，附带一个**默认折叠的「查看原始详情」开关**。

---

## 2. 端到端架构分层

```text
上游服务 / 运行时异常
        │
        ▼
┌────────────────────────────────────────────────────────┐
│ 1. 服务端与持久化层（语言无关、双轨载荷）                   │
│    • error: string           # 面向日志与排障的原始说明    │
│    • problem?: ErrorProblem  # 稳定 code + 插值 params   │
│    • 异步失败态：外层生命周期码 + 内层 problem + 原始文本   │
└───────────────────────────┬────────────────────────────┘
                            │  WS / HTTP RPC（errorFormatter 无损透传）
                            ▼
┌────────────────────────────────────────────────────────┐
│ 2. 客户端传输边界（区分网络故障与业务拒绝）                 │
│    • TransportError: server | disconnected | timeout   │
│    • 统一解包还原 problem，禁止把错误拍平成纯字符串          │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 3. 前端渐进式披露流水线（ErrorDisplay 视图模型）           │
│    • summary: 本地化一句话摘要（含环境级连锁故障去重）       │
│    • rawDetail?: 仅当具备增量技术信息时返回，默认折叠展示   │
└────────────────────────────────────────────────────────┘
```

### 2.1 三层错误模型

1. **传输层错误（Transport Error）**
   明确区分三类底层状态：
   - `server`：服务端明确返回业务或运行时错误；
   - `disconnected`：连接断开或尚未建立；
   - `timeout`：请求超时。
   让前端能一眼区分“网络/连接问题”与“服务端业务拒绝”，避免把断网误报成业务异常。

2. **结构化问题对象（`ErrorProblem`）**
   用稳定的机器可读 `code` 承载错误语义，用 `params` 承载可供前端 i18n 插值的结构化参数（如 `provider`、`limit`、`field`），不随文案润色破坏前后端兼容。

3. **双轨载荷（结构化码 + 原始诊断并行）**
   - 无论是实时协议（WebSocket）还是 HTTP RPC，错误响应都同时携带 `error: string`（原始诊断说明）与可选 `problem?: ErrorProblem`（结构化问题）。
   - 在 RPC 层的 `errorFormatter` 中将 `problem` 挂载到标准错误扩展字段，客户端在传输边界统一解包还原，确保**跨 WebSocket / HTTP RPC 链路不丢失结构化码**。
   - 对于异步任务或流式执行失败的持久化状态，同样保留两层语义：**外层生命周期码**（如 `restart`、`unavailable`、`gone`、`run_failed`）+ **内层上游业务 `problem`** + **原始错误文本**。

### 2.2 前端渐进式披露流水线

前端通过统一格式化器，将任意失败态收敛为标准视图模型 `ErrorDisplay`：

- **摘要生成优先级**：
  1. **优先查码翻译**：命中结构化 `problem.code` 时，查前端 i18n 映射表并注入 `params`，生成清晰且带行动指引的本地化文案；
  2. **兜底轻量提取**：未命中或无结构化码时，对原始文本做轻量清洗（剥离堆栈与冗余前缀，抽取首句可读原因）作为兜底摘要；
  3. **环境级连锁故障去重**：当进程重启或依赖服务不可用导致连续多条记录因同一环境码失败时，旧记录自动收敛为「同下方原因」，避免满屏刷屏式重复报错。
- **条件式展开入口（零无效交互）**：
  - 只有当 `rawDetail` 存在且**确实包含比 `summary` 更多的技术信息**（如 HTTP 状态码、堆栈、完整响应体，或与摘要内容实质不同）时，才在摘要下方渲染一个默认折叠的「原始详情 / Raw details」开关（带无障碍 `aria-expanded`，展开后以等宽字体展示）；
  - 对于语义已经完整明确的错误（如单纯的服务重启），不渲染多余的折叠按钮，避免“点开后看到的和外面一模一样”的交互噪声。

### 2.3 适用边界

- **适用**：前后端分离应用、多语言客户端、含异步长任务或第三方外部依赖调用的系统。
- **不适用**：
  - 仅面向内部脚本的纯 CLI 工具（直接输出带退出码的结构化 stderr 即可）；
  - 需要隐藏安全细节的鉴权/防枚举接口（例如登录密码错误与账号不存在，应由服务端刻意收敛错误码，避免把内部原始诊断下发到客户端）。

---

## 3. 核心设计取舍（Trade-offs）

### 取舍 1：前端做 i18n 翻译 vs. 服务端直接返回本地化文案

- **放弃服务端翻译**：服务端面向多客户端、多语言并发连接，且服务端日志需要统一、可检索的英文诊断信息；把文案耦合进服务端会让每次文案微调都变成后端发版。
- **最终选择**：服务端保持语言无关，只返回稳定 `code + params` 与英文原始诊断；翻译权完全归前端。旧版客户端遇到不认识的新 `code` 时，也能平滑回退到原始诊断摘要，保证向前兼容。

### 取舍 2：为高频可行动错误建码 vs. 强求 100% 穷举所有错误

- **放弃全量枚举**：第三方 API、外部进程与网络栈的报错形态是无限的，强行穷举会迅速演变为高维护债，甚至诱发脆弱的正则字符串匹配。
- **最终选择**：**只为高频、用户可理解且可采取行动的错误建立结构化码**（如鉴权失效、配额/余额不足、参数非法、请求超时、服务不可用等）；长尾错误统一走“兜底摘要 + 折叠原始详情”，绝不靠脆弱正则硬匹配所有第三方报错文案。

### 取舍 3：渐进式披露 vs. 彻底隐藏原始报错 / 默认全量展开

- **放弃彻底隐藏**：只显示“操作失败”会大幅拉高用户反馈沟通成本和开发者排障耗时。
- **放弃默认全量展开**：堆栈、JSON 响应体和状态码会直接污染主界面，对非技术用户不友好。
- **最终选择**：默认仅展示友好的一句话摘要，有增量信息时提供一键展开的等宽原始详情——在产品体验与工程可观测性之间取得最佳平衡。

### 取舍 4：跨传输层强制透传 `ErrorProblem` vs. 各链路各自拍平为字符串

- **痛点**：同一项业务能力往往同时暴露在 WebSocket、HTTP RPC 或异步任务持久化状态中。一旦某条链路把错误拍平成纯字符串，前端要么被迫维护多套错误处理分支，要么退化成用字符串子串反推错误类型。
- **最终选择**：把 `ErrorProblem` 提升为全栈一等公民，强制在每条传输链路与 RPC `errorFormatter` 边界无损透传与解包，确保前端始终面对同一份错误契约。

---

## 4. 最小接口参考

### 4.1 共享错误契约（前后端共用）

```ts
export type TransportErrorKind = "server" | "disconnected" | "timeout";

export interface ErrorProblem {
  /** 稳定错误码，不随文案调整破坏兼容 */
  code: string;
  /** 供前端 i18n 插值的结构化参数（如 provider、limit） */
  params?: Record<string, string | number>;
}

/** 跨 WS / HTTP RPC 的双轨错误载荷 */
export interface DualTrackErrorPayload {
  /** 面向日志与排障的原始诊断说明（英文/原文） */
  error: string;
  /** 面向前端本地化转译的结构化问题 */
  problem?: ErrorProblem;
}

/** 异步任务或流式回复的持久化失败状态 */
export interface PersistedRunFailure {
  /** 外层生命周期码，如 restart / unavailable / gone / run_failed */
  lifecycleCode: string;
  /** 内层上游业务错误（可选） */
  problem?: ErrorProblem;
  /** 原始错误文本 */
  rawError?: string;
}
```

### 4.2 RPC 边界透传示例

```ts
// 服务端：在 RPC errorFormatter 中保留结构化 problem
export function formatRpcError(err: unknown) {
  const problem = extractErrorProblem(err); // 从领域异常中提取 ErrorProblem
  return {
    message: err instanceof Error ? err.message : String(err),
    data: {
      ...(problem ? { problem } : {}),
    },
  };
}

// 客户端：在传输边界统一解包，禁止丢失 problem
export function unwrapClientError(err: unknown): {
  kind: TransportErrorKind;
  error: string;
  problem?: ErrorProblem;
} {
  // 区分 disconnected / timeout / server，并还原 data.problem
  // ...
}
```

### 4.3 前端渐进式披露视图模型

```ts
export interface ErrorDisplay {
  /** 默认展示给用户的可读摘要（已本地化） */
  summary: string;
  /** 仅当确实提供增量技术信息时返回，供默认折叠区域展示 */
  rawDetail?: string;
}

export function formatErrorDisplay(input: {
  problem?: ErrorProblem;
  rawError?: string;
  translate: (code: string, params?: Record<string, string | number>) => string | undefined;
}): ErrorDisplay {
  const translated = input.problem
    ? input.translate(input.problem.code, input.problem.params)
    : undefined;

  const fallbackSummary = extractReadableFirstLine(input.rawError) ?? "操作未能完成，请稍后重试。";
  const summary = translated ?? fallbackSummary;

  const normalizedRaw = input.rawError?.trim();
  const hasIncrementalDetail = Boolean(
    normalizedRaw && normalizedRaw !== summary && hasTechnicalContext(normalizedRaw, summary),
  );

  return {
    summary,
    rawDetail: hasIncrementalDetail ? normalizedRaw : undefined,
  };
}
```

UI 渲染约定：

- 仅当 `display.rawDetail` 存在时渲染折叠按钮；
- 折叠按钮必须带 `aria-expanded` 状态，默认折叠；
- 展开内容使用等宽字体（`monospace`）与可滚动/可复制容器呈现，保留原始格式。

---

## 5. 分层职责矩阵

| 层级 | 核心职责 | 禁止事项 |
|---|---|---|
| **服务端业务层** | 为高频可行动错误抛出带稳定 `code + params` 的领域异常；保留原始诊断文本 | 直接拼接多语言用户文案；泄露密钥或凭据到 `error` |
| **RPC / WS 传输边界** | 统一透传 `error + problem`；客户端区分 `server / disconnected / timeout` | 在中间层把结构化错误拍平成纯字符串 |
| **异步任务持久化层** | 同时记录外层生命周期码、内层业务 `problem` 与原始错误文本 | 只存模糊状态（如仅 `failed`）丢弃根因 |
| **前端格式化层** | 按 `code` 做 i18n 插值；未知码平滑降级；环境级连锁故障去重；判断增量 `rawDetail` | 用脆弱正则硬匹配所有第三方报错文案 |
| **前端展示层** | 默认展示简洁 `summary`；按需渲染默认折叠、带 `aria-expanded` 的等宽原始详情 | 无增量信息也渲染折叠按钮，或默认展开原始堆栈 |

---

## 6. 落地检查清单

- [ ] 前后端已共享 `ErrorProblem`（`code + params`）与双轨载荷契约，且 `code` 命名稳定、与展示文案解耦。
- [ ] WebSocket、HTTP RPC 与异步任务持久化链路均完整透传 `problem`，无任何边界将其拍平为纯字符串。
- [ ] 服务端保持语言无关，所有用户可读文案均在前端 i18n 映射表完成；未知 `code` 具备安全回退摘要。
- [ ] 前端仅在 `rawDetail` 提供增量排障信息时渲染默认折叠的「原始详情」入口，并正确设置 `aria-expanded` 与等宽展示。
- [ ] 连续环境级故障（如服务重启/不可用）具备去重收敛，不产生满屏重复报错。
- [ ] 安全敏感接口与通用报错均避免将凭据、Token 或内部私密路径拼入下发给客户端的 `error` 原文。
