import type { NextConfig } from 'next';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

const nextConfig: NextConfig = {
  transpilePackages: ['@madar/core', '@madar/db'],
};

// يتيح استخدام bindings الخاصة بـ Cloudflare (مثل D1) أثناء التطوير المحلي.
initOpenNextCloudflareForDev();

export default nextConfig;
