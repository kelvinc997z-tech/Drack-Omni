import "server-only";
import type { Channel } from "../types";
import { shopee } from "./shopee";
import { tiktok, tokopedia } from "./tiktok";
import type { MarketplaceAdapter } from "./types";

/** "demo" (default) simulates marketplaces locally; "live" calls the real APIs. */
export const MARKETPLACE_MODE: "demo" | "live" = process.env.MARKETPLACE_MODE === "live" ? "live" : "demo";

export const adapters: Record<Channel, MarketplaceAdapter> = { shopee, tiktok, tokopedia };


/** Secrets each channel needs (names only; values are never shown). TikTok and Tokopedia share one app. */
export const CHANNEL_KEYS: Record<Channel, string[]> = {
  shopee: ["SHOPEE_PARTNER_ID", "SHOPEE_PARTNER_KEY"],
  tiktok: ["TIKTOK_APP_KEY", "TIKTOK_APP_SECRET", "TIKTOK_SERVICE_ID"],
  tokopedia: ["TIKTOK_APP_KEY", "TIKTOK_APP_SECRET", "TIKTOK_SERVICE_ID"],
};

/** Names of the secrets missing for a channel (read at call time: Workers fill process.env per request). */
export const missingKeys = (channel: Channel) => CHANNEL_KEYS[channel].filter((k) => !process.env[k]);

export const channelReady = (channel: Channel) => missingKeys(channel).length === 0;

/** Label for "Kunci X belum diatur". */
export const KEY_OWNER: Record<Channel, string> = { shopee: "Shopee", tiktok: "TikTok Shop", tokopedia: "TikTok Shop" };
