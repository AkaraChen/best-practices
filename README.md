# best-practices

按工程问题整理最佳实践。每个主题以实践方案为主，收录相关的设计思想和可复用的智能体技能。

## 实践主题

### [版本化配置迁移器](./docs/versioned-config-migrator.md)

用独立的 `schemaVersion` 迁移链、原子写入和历史样本回放，验证旧版配置能否安全升级。

- 设计思想 · [迁移失败时保留原文件（Fail-Closed）](./content/principles/preserve-original-on-migration-failure.md)
- 配套技能 · [配置迁移审查](./skills/config-migration-review/SKILL.md)

### [结构化错误码与前端渐进式错误披露](./docs/structured-errors-progressive-disclosure.md)

用稳定的错误码向用户说明出错原因和下一步操作，按需展开诊断信息。

- 设计思想 · [面向用户的渐进式错误披露](./content/principles/progressive-error-disclosure.md)
- 配套技能 · [错误处理与披露审查](./skills/error-handling-review/SKILL.md)

## 内容维护

Astro Content Collections 从 `docs/*.md` 读取实践主题。设计思想放在 `content/principles/`，技能原文放在 `skills/<name>/SKILL.md`。在主题的 `relatedPrinciples`、`relatedSkills` 或资源的 `relatedPractices` 中填写对方的 ID 即可建立关联。

## 本地运行

```bash
bun install
bun run dev
bun run check
bun run build
```
