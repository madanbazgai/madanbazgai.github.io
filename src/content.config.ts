import { defineCollection, type SchemaContext } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const schema = ({ image }: SchemaContext) =>
  z.object({
    title: z.string(),
    date: z.coerce.date(),
    description: z.string().max(160),
    tags: z.array(z.string()).default([]),
    cover: z
      .object({
        image: image().or(z.url()),
        alt: z.string(),
        showInPost: z.boolean().default(false),
      })
      .optional(),
  });

export const collections = {
  blog: defineCollection({ loader: glob({ base: "./src/content/blog", pattern: "**/*.md" }), schema }),
};
