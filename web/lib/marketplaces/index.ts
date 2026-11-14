import "server-only";
import type { Channel } from "../types";
import { shopee } from "./shopee";
import { tiktok, tokopedia } from "./tiktok";
import type { MarketplaceAdapter } from "./types";

/** "demo" (default) simulates marketplaces locally; "live" calls the real APIs. */
export const MARKETPLACE_MODE: "demo" | "live" = process.env.MARKETPLACE_MODE === "live" ? "live" : "demo";

export const adapters: Record<Channel, MarketplaceAdapter> = { shopee, tiktok, tokopedia };

