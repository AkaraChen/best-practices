import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { APIRoute } from "astro";
import { getAllSkills } from "../../../lib/content";

export async function getStaticPaths() {
  const skills = await getAllSkills();
  return skills.map((entry) => ({
    params: { slug: entry.id },
  }));
}

export const GET: APIRoute = async ({ params }) => {
  const slug = params.slug;
  if (!slug) {
    return new Response("Not found", { status: 404 });
  }
  const skillPath = resolve(process.cwd(), "skills", slug, "SKILL.md");
  const content = await readFile(skillPath, "utf8");
  return new Response(content, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
};
