import type { MetadataRoute } from 'next';

const SITE = 'https://dash-studio-theta.vercel.app';
const PAGES: { path: string; priority: number }[] = [
  { path: '/', priority: 1 },
  { path: '/templates', priority: 0.8 },
  { path: '/collections', priority: 0.6 },
  { path: '/pricing', priority: 0.5 },
  { path: '/app', priority: 0.7 },
  { path: '/privacy', priority: 0.3 },
  { path: '/terms', priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: `${SITE}${p.path}`, changeFrequency: 'monthly', priority: p.priority }));
}
