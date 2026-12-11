import type { MetadataRoute } from 'next';
import { BRAND } from '@/lib/brand';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: ['/tentang', '/harga', '/bantuan', '/syarat', '/privasi'], disallow: ['/'] }],
    sitemap: `${BRAND.situs}/sitemap.xml`,
  };
}
