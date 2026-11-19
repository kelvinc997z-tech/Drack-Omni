import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Every test file gets its own data file so nothing ever touches data/db.json.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omnierp-test-"));
process.env.ERP_DATA_FILE = path.join(dir, "db.json");
delete process.env.MARKETPLACE_MODE;
// Marketplace retries back off by 1 ms instead of 500 ms.
process.env.MARKETPLACE_RETRY_BASE_MS = "1";
