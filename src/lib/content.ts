import { getCollection, type CollectionEntry } from "astro:content";

export type PrincipleEntry = CollectionEntry<"principles">;
export type PracticeEntry = CollectionEntry<"practices">;
export type SkillEntry = CollectionEntry<"skills">;

export interface PracticeBundle {
  practice: PracticeEntry;
  principles: PrincipleEntry[];
  skills: SkillEntry[];
}

export async function getPublishedPrinciples(): Promise<PrincipleEntry[]> {
  const entries = await getCollection("principles", ({ data }) => !data.draft);
  return entries.sort((a, b) => {
    const orderA = a.data.order ?? Number.MAX_SAFE_INTEGER;
    const orderB = b.data.order ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return a.data.title.localeCompare(b.data.title, "zh-CN");
  });
}

export async function getPublishedPractices(): Promise<PracticeEntry[]> {
  const entries = await getCollection("practices", ({ data }) => !data.draft);
  return entries.sort((a, b) => {
    const timeA = a.data.updatedAt?.getTime() ?? 0;
    const timeB = b.data.updatedAt?.getTime() ?? 0;
    if (timeA !== timeB) return timeB - timeA;
    return a.data.title.localeCompare(b.data.title, "zh-CN");
  });
}

export async function getAllSkills(): Promise<SkillEntry[]> {
  const entries = await getCollection("skills");
  return entries.sort((a, b) =>
    (a.data.title ?? a.data.name).localeCompare(b.data.title ?? b.data.name, "zh-CN"),
  );
}

export function formatDate(date?: Date): string | undefined {
  if (!date) return undefined;
  return date.toISOString().slice(0, 10);
}

/**
 * 以 Best Practice 为顶层主单元，聚合其下从属的设计思想（principles）与配套 Skills。
 * 同时兼容双向声明：既读取 practice.data.related*，也兼容子条目反向声明的 relatedPractices。
 */
export async function getPracticeBundles(): Promise<PracticeBundle[]> {
  const [practices, principles, skills] = await Promise.all([
    getPublishedPractices(),
    getPublishedPrinciples(),
    getAllSkills(),
  ]);

  return practices.map((practice) => ({
    practice,
    principles: principles.filter(
      (item) =>
        practice.data.relatedPrinciples.includes(item.id) ||
        item.data.relatedPractices.includes(practice.id),
    ),
    skills: skills.filter(
      (item) =>
        practice.data.relatedSkills.includes(item.id) ||
        item.data.relatedPractices.includes(practice.id),
    ),
  }));
}

export async function getPracticeBundle(id: string): Promise<PracticeBundle | undefined> {
  const bundles = await getPracticeBundles();
  return bundles.find((bundle) => bundle.practice.id === id);
}
