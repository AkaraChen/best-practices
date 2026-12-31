import {
  getAllSkills,
  getPublishedPractices,
  getPublishedPrinciples,
  type PracticeEntry,
  type PrincipleEntry,
  type SkillEntry,
} from "./content";

export type Entry = PrincipleEntry | PracticeEntry | SkillEntry;
export type Section = Entry["collection"];

export const sections = {
  principles: {
    label: "设计思想",
    description: "那些反复遇到的工程问题，以及我做取舍时遵循的原则。",
    icon: "lightbulb",
    load: getPublishedPrinciples,
  },
  practices: {
    label: "最佳实践",
    description: "从实际问题出发，记录方案的适用边界、实现细节与验证方法。",
    icon: "stack",
    load: getPublishedPractices,
  },
  skills: {
    label: "智能体技能",
    description: "把工程经验写成可复用的 Agent Skills。每项技能都提供完整的 SKILL.md 文件。",
    icon: "terminal-window",
    load: getAllSkills,
  },
};

export const sectionIds = Object.keys(sections) as Section[];
export const repository = "https://github.com/AkaraChen/best-practices";

export function describe(entry: Entry) {
  return {
    href: `/${entry.collection}/${entry.id}/`,
    title: entry.collection === "skills" ? entry.data.title ?? entry.data.name : entry.data.title,
    summary: entry.collection === "skills" ? entry.data.description : entry.data.summary,
  };
}

export async function getSections() {
  return Promise.all(sectionIds.map(async (id) => ({
    id,
    ...sections[id],
    entries: await sections[id].load(),
  })));
}
