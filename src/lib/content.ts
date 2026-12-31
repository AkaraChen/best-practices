import { getCollection, type CollectionEntry } from "astro:content";

export type PrincipleEntry = CollectionEntry<"principles">;
export type PracticeEntry = CollectionEntry<"practices">;
export type SkillEntry = CollectionEntry<"skills">;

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
