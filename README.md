# best-practices

按工程问题整理最佳实践。每个主题直接沉淀设计思想、架构取舍与落地方案，并附带可复用的智能体技能（Agent Skills）。

## 实践主题

### [版本化配置迁移器](./docs/versioned-config-migrator.md)

用独立的 `schemaVersion` 迁移链、原子写入和历史样本回放，验证旧版配置能否安全升级。

- 配套技能 · [配置迁移审查](./skills/config-migration-review/SKILL.md)

### [结构化错误码与前端渐进式错误披露](./docs/structured-errors-progressive-disclosure.md)

用稳定的错误码向用户说明出错原因和下一步操作，按需展开诊断信息。

- 配套技能 · [错误处理与披露审查](./skills/error-handling-review/SKILL.md)

## 内容维护

Astro Content Collections 从 `docs/*.md` 读取实践主题（设计思想与取舍直接写在主题正文内），配套技能放在 `skills/<name>/SKILL.md`。在主题的 `relatedSkills` 或技能的 `relatedPractices` 中填写对方的 ID 即可自动关联。

## 本地运行

```bash
bun install
bun run dev
bun run check
bun run build
```
