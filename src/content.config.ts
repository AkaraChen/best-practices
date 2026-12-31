import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const principles = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./content/principles" }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    order: z.number().int().optional(),
    tags: z.array(z.string()).default([]),
    relatedPractices: z.array(z.string()).default([]),
    relatedSkills: z.array(z.string()).default([]),
    updatedAt: z.coerce.date().optional(),
    draft: z.boolean().default(false),
  }),
});

const practices = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./docs" }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    category: z.string().optional(),
    tags: z.array(z.string()).default([]),
    relatedPrinciples: z.array(z.string()).default([]),
    relatedSkills: z.array(z.string()).default([]),
    updatedAt: z.coerce.date().optional(),
    draft: z.boolean().default(false),
  }),
});

const skills = defineCollection({
  loader: glob({
    pattern: "**/SKILL.md",
    base: "./skills",
    generateId: ({ entry }) => entry.replace(/\/SKILL\.md$/i, ""),
  }),
  schema: z.object({
    name: z.string(),
    title: z.string().optional(),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    relatedPrinciples: z.array(z.string()).default([]),
    relatedPractices: z.array(z.string()).default([]),
  }),
});

export const collections = {
  principles,
  practices,
  skills,
};
