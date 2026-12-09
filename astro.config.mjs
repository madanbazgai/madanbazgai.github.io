import { satteri } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, fontProviders, svgoOptimizer } from "astro/config";

const serviceWorker = () => ({
  name: "service-worker",
  hooks: {
    "astro:build:done": async ({ dir }) => {
      const root = fileURLToPath(dir);
      const files = (await readdir(root, { recursive: true }))
        .map((file) => file.replaceAll("\\", "/"))
        .filter((file) => /\.(html|css|js|woff2|json|webmanifest|ico)$/.test(file) && !["404.html", "sw.js"].includes(file))
        .sort();
      const hash = createHash("sha256");
      for (const file of files) hash.update(file).update(await readFile(join(root, file)));
      const shell = files.filter((file) => ["index.html", "blog/index.html"].includes(file) || /\.(css|js|woff2|webmanifest|ico)$/.test(file));
      const urls = shell.map((file) => `/${file.replace(/(^|\/)index\.html$/, "$1")}`);
      const template = await readFile(new URL("./src/service-worker.js", import.meta.url), "utf8");
      const sw = template
        .replace("__VERSION__", hash.digest("hex").slice(0, 12))
        .replace('["__PRECACHE__"]', JSON.stringify(urls));
      await writeFile(join(root, "sw.js"), sw);
    },
  },
});

const CODE_COLOR_FIXES = {
  light: { "#d73a49": "#cb2431", "#e36209": "#b45200" },
  dark: { "#fb4934": "#fb6a5a", "#928374": "#a89984" },
};

const markdownImages = ({ source }) => {
  let leadImage = /^\s*!\[/.test(source.replace(/^---\n[\s\S]*?\n---\n/, ""));
  return {
    name: "markdown-images",
    element: {
      filter: ["img"],
      visit(node, ctx) {
        ctx.setProperty(node, "sizes", "(min-width: 750px) 720px, 100vw");
        const still = !/\.(gif|webp)$/i.test(String(node.properties?.src));
        if (still) ctx.setProperty(node, "format", "avif");
        if (leadImage && still) {
          ctx.setProperty(node, "loading", "eager");
          ctx.setProperty(node, "fetchpriority", "high");
        }
        leadImage = false;
      },
    },
  };
};

export default defineConfig({
  site: "https://madanbajgai.com.np",
  trailingSlash: "always",
  build: { inlineStylesheets: "always" },
  integrations: [
    sitemap({ filter: (page) => !/\/(tags|search)\//.test(new URL(page).pathname) }),
    serviceWorker(),
  ],
  experimental: { svgOptimizer: svgoOptimizer() },
  image: { layout: "constrained", responsiveStyles: true, domains: ["images.ctfassets.net"] },
  markdown: {
    processor: satteri({ hastPlugins: [markdownImages] }),
    shikiConfig: {
      themes: { light: "github-light", dark: "gruvbox-dark-medium" },
      defaultColor: false,
      transformers: [
        { pre: (node) => void delete node.properties.style },
        {
          span(node) {
            if (typeof node.properties.style !== "string") return;
            node.properties.style = node.properties.style.replace(
              /--shiki-(light|dark):(#[0-9a-f]{6})/gi,
              (match, mode, color) => {
                const swap = CODE_COLOR_FIXES[mode][color.toLowerCase()];
                return swap ? `--shiki-${mode}:${swap}` : match;
              },
            );
          },
        },
      ],
    },
  },
  fonts: [
    {
      provider: fontProviders.local(),
      name: "madmax",
      cssVariable: "--font-madmax",
      fallbacks: [],
      options: {
        variants: [{ src: ["./src/assets/fonts/madmax.woff2"], weight: 500, style: "normal" }],
      },
    },
    {
      provider: fontProviders.fontsource(),
      name: "Geist Mono",
      cssVariable: "--font-geist-mono",
      fallbacks: ["monospace"],
      weights: [400],
      styles: ["normal"],
    },
  ],
});
