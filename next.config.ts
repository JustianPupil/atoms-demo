import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  basePath: "/atoms-demo",
  assetPrefix: "/atoms-demo",
  // Don't fail the production build on lint warnings; keep dev-time linting.
  eslint: { ignoreDuringBuilds: true },
  // Don't force a trailing-slash redirect; let the proxy and client agree.
  skipTrailingSlashRedirect: true,
  env: {
    // Exposed to the client bundle only if needed; LLM calls stay server-side.
  },
};

export default nextConfig;