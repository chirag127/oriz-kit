// Demo of the oriz-kit packages. CI checks its static export with scripts/check-demo.ts.
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  experimental: { optimizePackageImports: ['radix-ui', 'lucide-react'] },
};

export default nextConfig;
