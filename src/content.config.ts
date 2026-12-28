import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const games = defineCollection({
  loader: glob({
    base: './src/games',
    pattern: '*/game.json',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      description: z.string().min(1),
      controls: z.string().min(1),
      cover: image(),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      publishedAt: z.coerce.date(),
      status: z.enum(['draft', 'published']),
    }),
});

export const collections = { games };
