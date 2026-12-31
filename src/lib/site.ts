import type { PracticeBundle, PracticeEntry, SkillEntry } from "./content";

export type Entry = PracticeEntry | SkillEntry;

export const skillIndex = {
  href: "/skills/",
  label: "智能体技能",
  icon: "terminal-window",
};

export const repoName = "AkaraChen/best-practices";
export const repository = `https://github.com/${repoName}`;

export function describe(entry: Entry) {
  return {
    href: `/${entry.collection}/${entry.id}/`,
    title: entry.collection === "skills" ? entry.data.title ?? entry.data.name : entry.data.title,
    summary: entry.collection === "skills" ? entry.data.description : entry.data.summary,
  };
}

export function parentPractices(skill: SkillEntry, bundles: PracticeBundle[]) {
  return bundles
    .filter((bundle) => bundle.skills.some((item) => item.id === skill.id))
    .map(({ practice }) => practice);
}
