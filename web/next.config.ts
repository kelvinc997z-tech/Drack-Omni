import path from "node:path";
import type { NextConfig } from "next";

// The web app lives in web/ of a repo whose root is the Android project (which also
// has a package-lock.json). Pin the project root so Next.js doesn't pick the repo root.
const root = path.resolve(__dirname);

const nextConfig: NextConfig = {
  // Self-contained server (.next/standalone/server.js) for cPanel "Setup Node.js App"
  // hosting, where the app runs without node_modules. See docs/deploy-cpanel.md.
  output: "standalone",
  turbopack: { root },
  outputFileTracingRoot: root,
};

export default nextConfig;
