import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { placesLoader } from './lib/placesLoader';

const neighborhoods = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/neighborhoods' }),
  schema: z.object({
    name: z.string(),
    tagline: z.string(),
    description: z.string(),
    color: z.string(),
  }),
});

const places = defineCollection({
  loader: placesLoader('./src/content/places.yaml'),
  schema: z.object({
    name: z.string(),
    category: z.enum(['restaurant', 'cafeDessert', 'store', 'attraction']),
    description: z.string().default(''),
    address: z.string().optional(),
    lat: z.number().optional(),
    lng: z.number().optional(),
    // Manual override for the neighborhood slug. Only needed when there's no
    // address/coordinates to auto-detect a neighborhood from.
    neighborhood: z.string().optional(),
    // `nyc` places are kept off the main guide and map: only trips use them.
    region: z.enum(['boston', 'nyc']).default('boston'),
    photos: z.array(z.string()).max(2).default([]),
    tags: z.array(z.string()).default([]),
    url: z.string().url().optional(),
    bucketList: z.boolean().default(false),
    reason: z.string().optional(),
  }),
});

const posts = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    // In map order: a guide place's slug, or a spot outside the guide.
    places: z.array(z.union([z.string(), z.object({ name: z.string(), lat: z.number(), lng: z.number() })])).min(1),
    draft: z.boolean().default(false),
  }),
});

const trips = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/trips' }),
  schema: z.object({
    title: z.string(),
    start: z.coerce.date(),
    end: z.coerce.date(),
    // A day's stops are guide place slugs in visiting order. A day may be empty.
    days: z.array(
      z.object({
        date: z.coerce.date(),
        stops: z
          .array(z.object({ place: z.string(), part: z.enum(['Morning', 'Afternoon', 'Evening']).optional(), note: z.string().optional() }))
          .default([]),
      }),
    ),
  }),
});

export const collections = { neighborhoods, places, posts, trips };
