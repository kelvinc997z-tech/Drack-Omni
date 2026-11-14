import "server-only";
import { connection } from "next/server";
import { readDB } from "./db";

/** Load the DB for a request (opts the page out of static prerendering). */
export async function getDB() {
  await connection();
  return readDB();
}
