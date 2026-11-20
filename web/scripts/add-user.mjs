#!/usr/bin/env node
// Create or update a login account (new accounts belong to tenant #1, the business from before multi-tenancy).
// Usage: npm run user:add -- <email> <password> [name]
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const [email, password, ...nameParts] = process.argv.slice(2);
if (!email || !password) {
  console.error("Usage: npm run user:add -- <email> <password> [name]");
  process.exit(1);
}
if (password.length < 10) {
  console.error("Password minimal 10 karakter.");
  process.exit(1);
}

const file = process.env.USERS_FILE ?? path.join(process.cwd(), "data", "users.json");
const users = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
const e = email.trim().toLowerCase();
const salt = crypto.randomBytes(16);
const passwordHash = `scrypt$${salt.toString("hex")}$${crypto.scryptSync(password, salt, 64).toString("hex")}`;

const existing = users.find((u) => u.email === e);
if (existing) {
  existing.passwordHash = passwordHash;
  if (nameParts.length) existing.name = nameParts.join(" ");
  console.log(`Password ${e} diperbarui.`);
} else {
  users.push({ id: crypto.randomUUID(), email: e, name: nameParts.join(" ") || e.split("@")[0], passwordHash, createdAt: new Date().toISOString() });
  console.log(`User ${e} dibuat.`);
}
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(users, null, 2), { mode: 0o600 });
