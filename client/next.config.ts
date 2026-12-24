import type { NextConfig } from 'next';

const apiOrigin = (process.env.API_ORIGIN || 'http://localhost:5000').replace(/\/$/, '');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${apiOrigin}/api/:path*`,
      },
    ];
  },
  async headers() {
    const privatePaths = ['/dashboard', '/transactions', '/transactions/:path*', '/settings', '/admin'];
    return privatePaths.map((source) => ({
      source,
      headers: [
        {
          key: 'Cache-Control',
          value: 'private, no-store, no-cache, must-revalidate',
        },
      ],
    }));
  },
};

export default nextConfig;
