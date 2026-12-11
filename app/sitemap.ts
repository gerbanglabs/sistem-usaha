import type { MetadataRoute } from 'next';
import { BRAND } from '@/lib/brand';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/tentang', '/harga', '/bantuan', '/syarat', '/privasi'].map((p) => ({ url: `${BRAND.situs}${p}` }));
}
