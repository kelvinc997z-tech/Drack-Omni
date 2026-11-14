import path from "node:path";
import type { NextConfig } from "next";

// The web app lives in web/ of a repo whose root is the Android project (which also
// has a package-lock.json). Pin the project root so Next.js doesn't pick the repo root.
const root = path.resolve(__dirname);

const nextConfig: NextConfig = {
  turbopack: { root },
  outputFileTracingRoot: root,
};

export default nextConfig;
