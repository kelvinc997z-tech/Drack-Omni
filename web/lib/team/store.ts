import type { DB } from "../types";
import type { TeamAudit, TeamSettings, TeamState } from "./types";

export const DEFAULT_TEAM_SETTINGS: TeamSettings = { shiftStart: "08:00", shiftHours: 8, lateGraceMinutes: 10, maxShiftHours: 16 };

const empty = (): TeamState => ({ employees: [], attendance: [], payrollRuns: [], advances: [] });

/** The team state of a tenant document, created and filled with defaults on first write. */
export function teamOf(db: DB): TeamState {
  const t = (db.team ??= empty());
  t.employees ??= [];
  t.attendance ??= [];
  t.payrollRuns ??= [];
  t.advances ??= [];
  return t;
}

/** Read-only variant for render code: never mutates the snapshot. */
export function readTeam(db: DB): TeamState {
  const t = db.team;
  return { employees: t?.employees ?? [], attendance: t?.attendance ?? [], payrollRuns: t?.payrollRuns ?? [], advances: t?.advances ?? [], settings: t?.settings, audit: t?.audit ?? [], kiosk: t?.kiosk };
}

export function teamSettings(team: Pick<TeamState, "settings">): TeamSettings {
  return { ...DEFAULT_TEAM_SETTINGS, ...(team.settings ?? {}) };
}

const AUDIT_MAX = 500;

export function audit(team: TeamState, e: Omit<TeamAudit, "at"> & { at?: string }) {
  const list = (team.audit ??= []);
  list.push({ at: e.at ?? new Date().toISOString(), by: e.by, action: e.action, ...(e.employeeId ? { employeeId: e.employeeId } : {}), detail: e.detail });
  if (list.length > AUDIT_MAX) list.splice(0, list.length - AUDIT_MAX);
}
