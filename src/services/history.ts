/**
 * History data: clinical notes, treatment plans, prescriptions and medical
 * advice (clearance) letters, from the same API routes the web History page uses.
 */
import { api } from "./api";

export type NoteTemplate = "SOAP" | "DARE" | "APIE" | "HPI" | "COLDSP" | string;
export type Severity = "Major" | "Moderate" | "Minor";

export interface DrugInteractionResults {
  interactions?: Array<{
    id?: string;
    dental_drug: string;
    patient_drug: string;
    severity: Severity;
    interaction_description: string;
    management_tip: string;
  }>;
  allergyWarnings?: Array<{ allergy: string; dentalDrug: string; severity: Severity; warning: string }>;
  checkedAt?: string | null;
}

export interface ClinicalNote {
  id: string;
  patient_id: string | null;
  template: NoteTemplate;
  transcription: string;
  formatted_note: string | null;
  audio_url?: string | null;
  clinical_json?: any;
  drug_interaction_results?: DrugInteractionResults | null;
  status: "draft" | "final";
  created_at: string;
  updated_at: string;
  /** Null when the note has no patient (the API's LEFT JOIN returns an object of nulls). */
  patient: { id: string; name: string; date_of_birth?: string | null } | null;
}

export interface TreatmentCode {
  code: string;
  category?: string;
  procedure?: string;
  description?: string;
  codeDescription?: string;
  toothNumber?: string | null;
  procedureCode?: string;
  confidence?: number;
  fee?: number;
}

export interface TreatmentPlan {
  id: string;
  clinical_note_id: string | null;
  transcription: string;
  extracted_codes: TreatmentCode[];
  generated_codes: TreatmentCode[];
  edited_plan: any;
  plan_options: any[];
  selected_option_index: number | null;
  status: string;
  created_at: string;
}

export interface Prescription {
  id: string;
  patient_id: string;
  clinical_note_id?: string | null;
  drug_name: string;
  formulation_display: string;
  dose_display: string;
  sig_text: string;
  quantity_display: string;
  prescriber_notes?: string;
  population_type: string;
  created_at: string;
  patient?: { name: string | null } | null;
}

export interface ClearanceRequest {
  id: string;
  patient_id?: string | null;
  clinical_note_id?: string | null;
  patient_name: string | null;
  physician_name: string | null;
  physician_email: string | null;
  status: string | null;
  extracted_conditions: any[] | null;
  planned_treatments: string[] | null;
  letter_html: string | null;
  letter_edited_html: string | null;
  created_at: string;
}

type PhiResource = "clinical_note" | "treatment_plan" | "patient" | "clearance_request";

const normalizeNote = (n: any): ClinicalNote => ({
  ...n,
  template: n.template || "SOAP",
  transcription: n.transcription ?? "",
  formatted_note: n.formatted_note ?? null,
  status: n.status === "draft" ? "draft" : "final",
  patient: n.patient?.id ? n.patient : null,
});

export const historyService = {
  /** Includes drafts by default (History); the Dashboard counts finished notes only, as on web. */
  async listNotes({ includeDrafts = true }: { includeDrafts?: boolean } = {}): Promise<ClinicalNote[]> {
    const r = await api.get<{ clinical_notes: any[] }>(
      "list-clinical-notes",
      includeDrafts ? { include_drafts: "true" } : undefined,
    );
    return (r?.clinical_notes ?? []).map(normalizeNote);
  },

  async listTreatmentPlans(): Promise<TreatmentPlan[]> {
    const r = await api.get<{ treatment_plans: TreatmentPlan[] }>("list-treatment-plans");
    return r?.treatment_plans ?? [];
  },

  async listPrescriptions(): Promise<Prescription[]> {
    const r = await api.get<{ prescriptions: Prescription[] }>("list-prescriptions");
    return r?.prescriptions ?? [];
  },

  async listClearanceRequests(): Promise<ClearanceRequest[]> {
    const r = await api.get<{ clearance_requests: ClearanceRequest[] }>("list-clearance-requests");
    return r?.clearance_requests ?? [];
  },

  async deleteNote(id: string): Promise<void> {
    await api.post("delete-clinical-note", { id });
    // Server-side audit covers deletes; the client logs only view and export.
  },
};

/**
 * PHIPA audit trail, same as the web app: every list view / export / delete
 * of PHI is logged. Failures never block the UI.
 */
let lastBatch = 0;
/** Client-side PHI audit: only what the server can't see (on-screen views and copy/export/share/print). */
export async function logPhiAccess(action: "view" | "export", resourceType: PhiResource, ids: string[]) {
  if (ids.length === 0) return;
  if (action === "view" && ids.length > 1) {
    if (Date.now() - lastBatch < 3000) return;
    lastBatch = Date.now();
  }
  try {
    // Single records use create-phi-log, as on web; batches use bulk-create-phi-logs.
    if (ids.length === 1) {
      await api.post("create-phi-log", { resource_type: resourceType, resource_id: ids[0], action });
      return;
    }
    await api.post("bulk-create-phi-logs", {
      logs: ids.map((resource_id) => ({ resource_type: resourceType, resource_id, action })),
    });
  } catch (e) {
    console.warn("PHI audit log failed", e);
  }
}

// ------------------------------------------------------------- helpers

export function maxDrugSeverity(note: ClinicalNote): Severity | null {
  const r = note.drug_interaction_results;
  if (!r) return null;
  const all = [...(r.interactions ?? []), ...(r.allergyWarnings ?? [])];
  if (all.some((i) => i.severity === "Major")) return "Major";
  if (all.some((i) => i.severity === "Moderate")) return "Moderate";
  return all.length ? "Minor" : null;
}

export function hasPerioData(note: ClinicalNote): boolean {
  const p = note.clinical_json?.periodontal_probing;
  if (!p) return false;
  return Array.isArray(p) ? p.length > 0 : Object.keys(p).length > 0;
}

export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export interface PlanItem {
  tooth: string;
  procedure: string;
  code: string;
  category: string;
  confidence: number | null;
}

/** Same precedence and normalisation as the web NoteDetailDialog: edited plan, then generated, then extracted codes. */
export function planItems(plan: TreatmentPlan | undefined): PlanItem[] {
  if (!plan) return [];
  const items: any[] = Array.isArray(plan.edited_plan) && plan.edited_plan.length
    ? plan.edited_plan
    : plan.generated_codes?.length
      ? plan.generated_codes
      : plan.extracted_codes ?? [];
  if (!Array.isArray(items)) return [];
  const tooth = (t?: string | null) => {
    const v = t?.trim();
    if (!v || v === "—") return "—";
    return /^\d+$/.test(v) ? `#${v}` : v;
  };
  const sentence = (t?: string | null) => {
    const v = t?.trim();
    return v && v !== "—" ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : "—";
  };
  return items.map((i) => ({
    tooth: tooth(i.toothNumber || i.tooth_fdi || i.tooth),
    procedure: sentence(i.procedure || i.procedure_name || i.description),
    code: i.procedureCode || i.code || i.oda_code || "—",
    category: i.category || "—",
    confidence: i.confidence ?? i.similarity ?? null,
  }));
}

/** Last loaded notes and plans, so the detail screen opens instantly without re-fetching. */
export const historyCache = {
  notes: new Map<string, ClinicalNote>(),
  plansByNote: new Map<string, TreatmentPlan>(),
};
