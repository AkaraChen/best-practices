import { defineConfig } from "astro/config";
import { satteri } from "@astrojs/markdown-satteri";
import tailwindcss from "@tailwindcss/vite";
import { markdownFigures } from "./src/markdown/figures.ts";

export default defineConfig({
  output: "static",
  vite: { plugins: [tailwindcss()] },
  markdown: {
    processor: satteri({ mdastPlugins: [markdownFigures] }),
    shikiConfig: {
      themes: { light: "github-light-default", dark: "github-dark-default" },
    },
  },
});
