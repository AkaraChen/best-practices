import {
  getAllSkills,
  getPublishedPrinciples,
  type PracticeBundle,
  type PracticeEntry,
  type PrincipleEntry,
  type SkillEntry,
} from "./content";

export type Resource = PrincipleEntry | SkillEntry;
export type Entry = PracticeEntry | Resource;

export const resources = {
  principles: {
    label: "设计思想",
    description: "按设计思想查找相关的最佳实践，了解每项取舍的适用条件。",
    icon: "lightbulb",
    load: getPublishedPrinciples,
  },
  skills: {
    label: "智能体技能",
    description: "查看各个实践主题的配套技能，复制安装命令或下载原始 SKILL.md 文件。",
    icon: "terminal-window",
    load: getAllSkills,
  },
};

export const resourceIds = Object.keys(resources) as Resource["collection"][];
export const repoName = "AkaraChen/best-practices";
export const repository = `https://github.com/${repoName}`;

export function describe(entry: Entry) {
  return {
    href: `/${entry.collection}/${entry.id}/`,
    title: entry.collection === "skills" ? entry.data.title ?? entry.data.name : entry.data.title,
    summary: entry.collection === "skills" ? entry.data.description : entry.data.summary,
  };
}

export function parentPractices(entry: Resource, bundles: PracticeBundle[]) {
  return bundles
    .filter((bundle) => bundle[entry.collection].some((item) => item.id === entry.id))
    .map(({ practice }) => practice);
}

export function topicSections({ principles, skills }: PracticeBundle) {
  return [
    { id: "topic-principles", label: "设计思想", icon: resources.principles.icon, entries: principles },
    { id: "topic-guide", label: "实践方案", icon: "book-open-text", entries: null },
    { id: "topic-skills", label: "配套技能", icon: resources.skills.icon, entries: skills },
  ].filter(({ entries }) => entries === null || entries.length > 0);
}
