import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/og-card'] },
    sitemap: 'https://dash-studio-theta.vercel.app/sitemap.xml',
  };
}
