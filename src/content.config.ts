import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const place = z.object({
  name: z.string(),
  description: z.string().default(''),
  address: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  rating: z.number().min(0).max(5).optional(),
  photos: z.array(z.string()).max(2).default([]),
  tags: z.array(z.string()).default([]),
  url: z.string().url().optional(),
  bucketList: z.boolean().default(false),
  reason: z.string().optional(),
});

const neighborhoods = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/neighborhoods' }),
  schema: z.object({
    name: z.string(),
    tagline: z.string(),
    description: z.string(),
    color: z.string(),
    photos: z.array(z.string()).max(4).default([]),
    restaurants: z.array(place).default([]),
    cafesDesserts: z.array(place).default([]),
    attractions: z.array(place).default([]),
  }),
});

export const collections = { neighborhoods };
