import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Every test file gets its own data file so nothing ever touches data/db.json.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omnierp-test-"));
process.env.ERP_DATA_FILE = path.join(dir, "db.json");
delete process.env.MARKETPLACE_MODE;
// Marketplace retries back off by 1 ms instead of 500 ms.
process.env.MARKETPLACE_RETRY_BASE_MS = "1";
// Accounts, the tenant registry and pending OTP codes live next to the data file too.
process.env.USERS_FILE = path.join(dir, "users.json");
// Unit tests call lib functions directly, outside any request: they run as tenant #1 unless a test
// sets the tenant itself (withTenant) or turns the fallback off (the tenancy isolation tests).
(globalThis as Record<symbol, unknown>)[Symbol.for("drack-omni.test-tenant")] = "t1";
