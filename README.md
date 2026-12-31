# best-practices

工程设计思想、最佳实践与可复用 Agent Skills 沉淀（由 Astro + Astro Content Collections 驱动）。

## 目录

### 设计思想（`content/principles/`）

- [迁移失败时保留原文件（Fail-Closed）](./content/principles/preserve-original-on-migration-failure.md) — 遇到未知版本、损坏数据或外部并发修改时，宁可显式报错中止，绝不静默覆盖用户原文件。

### 最佳实践（`docs/`）

- [版本化配置迁移器（Versioned Config Migrator）最佳实践](./docs/versioned-config-migrator.md) — 通过独立的 `schemaVersion` 迁移链、原子落盘与 Git Tag 历史样本回放，解耦跨版本配置升级与 E2E 验收矩阵。
- [结构化错误码与前端渐进式错误披露最佳实践](./docs/structured-errors-progressive-disclosure.md) — 通过传输层分类、双轨错误载荷与前端渐进式披露，兼顾用户可读性、多语言体验与排障可观测性。

### Agent Skills（`skills/`）

- [配置迁移审查（`config-migration-review`）](./skills/config-migration-review/SKILL.md) — 审查涉及本地 JSON 配置演进、迁移链与回归样本的变更。

## 本地运行

```bash
bun install
bun run dev
bun run check
bun run build
```
