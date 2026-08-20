import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Not "standalone": the production image runs `next start` against a full
  // production node_modules, because the same image also has to run the
  // Prisma CLI (migrations) and the tsx worker (scraper) - see Dockerfile.
};

export default nextConfig;
