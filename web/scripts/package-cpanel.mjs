#!/usr/bin/env node
// Assemble a cPanel-ready folder from a `next build` with output: "standalone".
// Result: dist/cpanel/ with server.js (startup file), .next/static, public and tmp/restart.txt.
// Usage: npm run build:cpanel   (then zip or FTP-upload dist/cpanel)
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const out = path.join(root, "dist", "cpanel");

if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error('No .next/standalone/server.js. Run "next build" with output: "standalone" first.');
  process.exit(1);
}

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(standalone, out, { recursive: true });
fs.cpSync(path.join(root, ".next", "static"), path.join(out, ".next", "static"), { recursive: true });
if (fs.existsSync(path.join(root, "public"))) fs.cpSync(path.join(root, "public"), path.join(out, "public"), { recursive: true });

// Never ship local data or secrets.
for (const p of ["data", ".env", ".env.local", ".env.production"]) fs.rmSync(path.join(out, p), { recursive: true, force: true });

// Touching tmp/restart.txt makes Passenger (cPanel) restart the app after an upload.
fs.mkdirSync(path.join(out, "tmp"), { recursive: true });
fs.writeFileSync(path.join(out, "tmp", "restart.txt"), new Date().toISOString() + "\n");

const size = (dir) => fs.readdirSync(dir, { withFileTypes: true }).reduce((a, e) => {
  const p = path.join(dir, e.name);
  return a + (e.isDirectory() ? size(p) : fs.statSync(p).size);
}, 0);
console.log(`cPanel package ready: ${path.relative(root, out)} (${(size(out) / 1e6).toFixed(1)} MB). Startup file: server.js`);
