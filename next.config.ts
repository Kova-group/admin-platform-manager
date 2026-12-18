import type { NextConfig } from 'next';

/**
 * Static export: the previous deployment model was "serve static files from
 * anywhere" (PowerShell dev servers / GitHub Pages style). Keeping
 * `output: 'export'` preserves that while gaining the Next.js toolchain.
 * All data flows browser -> Kova API directly, so no server runtime is needed.
 */
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  images: {
    // Avatars are remote (backend media / user uploads) rendered with plain
    // <img>; the optimizer would need a server or loader config we don't have.
    unoptimized: true,
  },
};

export default nextConfig;
