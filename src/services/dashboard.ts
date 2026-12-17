/**
 * Dashboard data: same sources and rules as the web Dashboard page
 * (pages/Dashboard.tsx, lib/dashboard-metrics.ts, components/dashboard/UsageMeter.tsx).
 */
import { api } from "./api";
import { ClinicalNote, historyCache, historyService } from "./history";

export interface UsageStatus {
  tier: string;
  notesUsed: number;
  notesLimit: number | null;
  topupCredits: number;
  remaining: number | null;
  isUnlimited: boolean;
  scribingSecondsUsed?: number;
  scribingHoursLimit?: number | null;
  scribingLimitReached?: boolean;
}

/** True when save-clinical-note would be refused (monthly note quota used up). */
export const atNoteLimit = (u: UsageStatus | null) => !!u && !u.isUnlimited && u.remaining !== null && u.remaining <= 0;

export interface Patient {
  id: string;
  name: string;
  created_at?: string;
}

export interface RecentPatient {
  id: string;
  name: string;
  lastVisit: string | null;
  noteCount: number;
  lastTemplate: string | null;
}

export interface DashboardData {
  notesToday: number;
  totalNotes: number;
  patientCount: number;
  thisWeek: number;
  recentNotes: ClinicalNote[];
  recentPatients: RecentPatient[];
}

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

/** Port of buildPatientSummary from the web's dashboard-metrics.ts. */
export function buildPatientSummary(notes: ClinicalNote[], patients: Patient[] | null, limit = 6) {
  const withNotes = new Map<string, RecentPatient>();
  for (const note of notes) {
    const pid = note.patient_id;
    const pname = note.patient?.name;
    if (!pid || !pname) continue;
    const existing = withNotes.get(pid);
    if (!existing) {
      withNotes.set(pid, { id: pid, name: pname, lastVisit: note.created_at, noteCount: 1, lastTemplate: note.template ?? null });
      continue;
    }
    const newer = new Date(note.created_at) > new Date(existing.lastVisit as string);
    withNotes.set(pid, {
      ...existing,
      noteCount: existing.noteCount + 1,
      lastVisit: newer ? note.created_at : existing.lastVisit,
      lastTemplate: newer ? note.template ?? null : existing.lastTemplate,
    });
  }
  const visited = [...withNotes.values()].sort(
    (a, b) => new Date(b.lastVisit as string).getTime() - new Date(a.lastVisit as string).getTime(),
  );
  const notYetVisited = (patients ?? [])
    .filter((p) => !withNotes.has(p.id))
    .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
    .map((p): RecentPatient => ({ id: p.id, name: p.name, lastVisit: null, noteCount: 0, lastTemplate: null }));
  return {
    totalPatients: patients ? patients.length : withNotes.size,
    recentPatients: [...visited, ...notYetVisited].slice(0, limit),
  };
}

export const dashboardService = {
  async load(): Promise<DashboardData> {
    // Like the web: a patients failure must not hide the note stats.
    const [notes, patients] = await Promise.all([
      historyService.listNotes({ includeDrafts: false }),
      api
        .get<{ patients: Patient[] }>("list-patients")
        .then((r) => r?.patients ?? [])
        .catch((e) => {
          console.warn("Dashboard patients load error", e);
          return null;
        }),
    ]);
    notes.forEach((n) => historyCache.notes.set(n.id, n));
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const { totalPatients, recentPatients } = buildPatientSummary(notes, patients);
    return {
      notesToday: notes.filter((n) => isToday(n.created_at)).length,
      totalNotes: notes.length,
      patientCount: totalPatients,
      thisWeek: notes.filter((n) => new Date(n.created_at).getTime() >= weekAgo).length,
      recentNotes: notes.slice(0, 5),
      recentPatients,
    };
  },

  usage: () => api.post<UsageStatus>("get-usage-status", {}),
};
