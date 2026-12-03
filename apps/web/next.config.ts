import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@campus-connect/ui', '@campus-connect/shared-types', '@campus-connect/api-client'],
};

export default nextConfig;
