import "server-only";
import { newId, writeDB } from "../db";
import { nextNumber, wavesOf } from "./common";
import { pickList, waveCandidates } from "./waves";

export function createWave(orderIds: string[]) {
  return writeDB((db) => {
    const ok = new Set(waveCandidates(db).map((o) => o.id));
    const ids = [...new Set(orderIds)].filter((id) => ok.has(id));
    if (!ids.length) throw new Error("Pilih pesanan Perlu Diproses atau Siap Kirim yang belum masuk wave lain");
    const waves = wavesOf(db);
    const w = { id: newId("wv"), number: nextNumber("WV", waves.map((x) => x.number)), createdAt: new Date().toISOString(), orderIds: ids, status: "open" as const, pickedLines: [] };
    waves.push(w);
    return { wave: w, skipped: orderIds.length - ids.length };
  });
}

export function togglePickLine(waveId: string, key: string) {
  writeDB((db) => {
    const w = wavesOf(db).find((x) => x.id === waveId);
    if (!w) throw new Error("Wave tidak ditemukan");
    if (w.status !== "open") throw new Error("Wave sudah selesai diambil");
    if (!pickList(db, w.orderIds).some((g) => g.lines.some((l) => l.key === key))) throw new Error("Baris pick list tidak ditemukan");
    w.pickedLines = w.pickedLines.includes(key) ? w.pickedLines.filter((k) => k !== key) : [...w.pickedLines, key];
  });
}

/** All lines taken from the shelves: close the wave so its orders can join a new one if needed. */
export function completeWave(waveId: string) {
  writeDB((db) => {
    const w = wavesOf(db).find((x) => x.id === waveId);
    if (!w) throw new Error("Wave tidak ditemukan");
    if (w.status !== "open") throw new Error("Wave sudah selesai diambil");
    w.pickedLines = pickList(db, w.orderIds).flatMap((g) => g.lines.map((l) => l.key));
    w.status = "picked";
    w.pickedAt = new Date().toISOString();
  });
}

export function deleteWave(waveId: string) {
  writeDB((db) => {
    db.waves = wavesOf(db).filter((w) => w.id !== waveId);
  });
}
