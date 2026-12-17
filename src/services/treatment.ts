/**
 * Treatment planning, ODA billing codes and drug interactions.
 * Same routes, payloads and post-processing as the web (pages/Index.tsx,
 * components/TreatmentPlanDisplay.tsx, components/CdtCodesPanel.tsx).
 */
import { api } from "./api";
import type { ClinicalJson } from "../clinical/types";
import { classifyTreatmentStatus, dedupeCodes, dropToothlessToothCodes } from "../clinical/codes";

// ------------------------------------------------------------------ types

export interface CodeAlternative {
  code: string;
  description: string;
  category: string;
  fee: number | null;
}

export interface TreatmentItem {
  id: string;
  toothNumber: string; // "#36" or ""
  procedure: string;
  description: string;
  procedureCode: string | null;
  codeDescription?: string | null;
  category: string | null;
  fee: number | null;
  confidence: number; // 0–100
  selected: boolean;
  needsRegeneration?: boolean;
  confirmed?: boolean;
  alternatives?: CodeAlternative[];
}

/** Code suggested on the AI Note panel ("ODA Billing Codes"). */
export interface SuggestedCode {
  code: string;
  description: string;
  category: string;
  confidence: number; // 0–1
  tooth_fdi: string | null;
  treatment_status: "performed" | "planned";
}

/** Documented shape (API answers 3.7); the web's own TypeScript type for this is wrong. */
export interface DrugInteraction {
  dental_drug: string;
  patient_drug: string;
  severity: "Major" | "Moderate" | "Minor" | string;
  interaction_description: string;
  management_tip?: string;
}
export interface AllergyWarning {
  allergy: string;
  dentalDrug: string;
  severity?: string;
  warning: string;
}
export interface DrugCheck {
  interactions: DrugInteraction[];
  allergyWarnings: AllergyWarning[];
  patientMedications: string[];
  dentalDrugs: string[];
  allergies: string[];
  checkedAt: string;
}

export const CATEGORY_ORDER = [
  "Diagnostic", "Preventive", "Restorative", "Endodontics", "Periodontics",
  "Prosthodontics", "Oral Surgery", "Orthodontics", "Adjunctive", "Other",
];

// ------------------------------------------------------------------ helpers

export const normalizeTooth = (tooth: string | null | undefined): string => {
  const t = (tooth ?? "").trim();
  if (!t) return "";
  return /^\d+$/.test(t) ? `#${t}` : t;
};
const sentence = (text: string | null | undefined) => {
  const t = (text ?? "").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : "";
};
const keywords = (text: string) => text.toLowerCase().split(" ").filter((w) => w.length > 3);
const drugName = (d: unknown) => (typeof d === "string" ? d : (d as { name?: string })?.name ?? "").trim();
export const severityRank = (s?: string) => ({ major: 3, moderate: 2, minor: 1 } as Record<string, number>)[(s ?? "").toLowerCase()] ?? 0;

/** Row shape stored in treatment_plans.generated_codes (same as web). */
const toDb = (items: TreatmentItem[]) =>
  items.map((i) => ({
    code: i.procedureCode || "",
    description: i.description,
    fee: i.fee ?? undefined,
    toothNumber: i.toothNumber || null,
    category: i.category || null,
    confidence: i.confidence || null,
    procedure: i.procedure || i.description,
    procedureCode: i.procedureCode || null,
    codeDescription: i.codeDescription || null,
  }));

interface RawPlanItem { tooth: string | null; procedure: string; category?: string; confidence?: number }
interface GeneratedCode {
  id: string;
  toothNumber: string | null;
  tooth?: string | null;
  procedureCode: string | null;
  procedure: string;
  codeDescription: string | null;
  description: string;
  category: string | null;
  fee: number | string | null;
  confidence: number;
  similarity?: number;
  alternatives?: CodeAlternative[];
}

async function extractPlanItems(clinicalJson: ClinicalJson | null, soapNote: string): Promise<RawPlanItem[]> {
  const r = await api.post<{ treatment_items?: RawPlanItem[] }>(
    "extract-treatment-plan",
    clinicalJson ? { clinicalJson } : { soapNote },
  );
  return Array.isArray(r?.treatment_items) ? r.treatment_items : [];
}

// ------------------------------------------------------------------ service

export const treatmentService = {
  /** extract-treatment-plan → editable items (all selected, no codes yet). */
  async extractPlan(clinicalJson: ClinicalJson | null, soapNote: string): Promise<TreatmentItem[]> {
    const raw = await extractPlanItems(clinicalJson, soapNote);
    return raw.map((item, i) => ({
      id: `extracted-${i}`,
      toothNumber: normalizeTooth(item.tooth),
      procedure: sentence(item.procedure),
      description: sentence(item.procedure),
      procedureCode: null,
      category: item.category || "Other",
      fee: null,
      confidence: Math.round((item.confidence || 0.8) * 100),
      selected: true,
    }));
  },

  /** create-treatment-plan linked to the note; returns the plan id. */
  async createPlan(noteId: string, items: TreatmentItem[]): Promise<string> {
    const r = await api.post<{ id?: string; plan?: { id: string } }>("create-treatment-plan", {
      clinical_note_id: noteId,
      generated_codes: toDb(items),
    });
    const id = r?.id ?? r?.plan?.id;
    if (!id) throw new Error("The treatment plan couldn't be saved.");
    return id;
  },

  /** API Gateway only exposes POST; the web maps its PUT to this route. */
  async updatePlan(planId: string, items: TreatmentItem[]): Promise<void> {
    await api.post("update-treatment-plan", { id: planId, generated_codes: toDb(items) });
  },

  /**
   * generate-treatment-codes for selected items that still need a code (user-confirmed codes are kept).
   * Returns the merged list and how many items were sent.
   */
  async generateCodes(planId: string | null, items: TreatmentItem[], firstTime: boolean) {
    const targets = items.filter(
      (i) => i.selected && (firstTime ? !i.procedureCode : (i.needsRegeneration || !i.procedureCode) && !i.confirmed),
    );
    if (targets.length === 0) return { items, sent: 0, matched: 0 };
    const r = await api.post<{ items?: GeneratedCode[] }>("generate-treatment-codes", {
      treatment_plan_id: planId,
      items: targets.map((i) => ({ id: i.id, tooth: i.toothNumber, procedure: i.description, keywords: keywords(i.description) })),
    });
    const byId = new Map((r?.items ?? []).map((g) => [g.id, g]));
    let matched = 0;
    const merged = items.map((i) => {
      const g = byId.get(i.id);
      if (!g) return i;
      if (g.procedureCode) matched++;
      return {
        ...i,
        procedureCode: g.procedureCode,
        codeDescription: g.codeDescription,
        category: g.category ?? i.category,
        fee: g.fee !== null && g.fee !== undefined ? Number(g.fee) : null,
        // 0–100 from the server (50 = no good match); older responses only sent similarity 0–1.
        confidence: typeof g.confidence === "number" && g.confidence > 0 ? Math.round(g.confidence) : g.similarity ? Math.round(g.similarity * 100) : i.confidence,
        needsRegeneration: false,
        confirmed: false,
        alternatives: g.alternatives ?? [],
      };
    });
    return { items: merged, sent: targets.length, matched };
  },

  /** "Suggest Codes" on the AI Note: extract items, then look up one code each (same pipeline as Treatment Planning). */
  async suggestCodes(clinicalJson: ClinicalJson): Promise<SuggestedCode[]> {
    const raw = await extractPlanItems(clinicalJson, "");
    if (raw.length === 0) return [];
    const r = await api.post<{ items?: GeneratedCode[] }>("generate-treatment-codes", {
      items: raw.map((item, i) => ({ id: `suggest-${i}`, tooth: item.tooth || "", procedure: item.procedure, keywords: keywords(item.procedure) })),
    });
    const mapped: SuggestedCode[] = (r?.items ?? [])
      .filter((g) => g.procedureCode)
      .map((g) => ({
        code: g.procedureCode as string,
        description: g.codeDescription || g.description || "",
        category: g.category || "Other",
        confidence: (g.confidence || 0) / 100,
        tooth_fdi: g.toothNumber ? g.toothNumber.replace("#", "") : null,
        treatment_status: classifyTreatmentStatus({ tooth: g.toothNumber, procedure: g.procedure || g.description }, clinicalJson),
      }));
    return dedupeCodes(dropToothlessToothCodes(mapped));
  },

  /** extract-drugs-from-soap → check-drug-interactions, then persist on the note (as web). */
  async checkDrugs(
    noteId: string | null,
    clinicalJson: ClinicalJson | null,
    soapNote: string,
    extra: { patient?: string[]; dental?: string[] } = {},
  ): Promise<DrugCheck> {
    const ex = await api.post<{ patientMedications?: unknown[]; dentalDrugs?: unknown[]; allergies?: unknown[] }>(
      "extract-drugs-from-soap",
      clinicalJson ? { clinicalJson } : { soapNote },
    );
    const uniq = (l: string[]) => [...new Set(l.filter(Boolean))];
    const patientMedications = uniq([...(ex?.patientMedications ?? []).map(drugName), ...(extra.patient ?? [])]);
    const dentalDrugs = uniq([...(ex?.dentalDrugs ?? []).map(drugName), ...(extra.dental ?? [])]);
    const allergies = uniq((ex?.allergies ?? []).map(drugName));
    const r = await api.post<{ interactions?: DrugInteraction[]; allergyWarnings?: AllergyWarning[] }>("check-drug-interactions", {
      patientDrugs: patientMedications,
      dentalDrugs,
      patientAllergies: allergies,
    });
    const result: DrugCheck = {
      interactions: r?.interactions ?? [],
      allergyWarnings: r?.allergyWarnings ?? [],
      patientMedications,
      dentalDrugs,
      allergies,
      checkedAt: new Date().toISOString(),
    };
    if (noteId) await treatmentService.saveDrugResults(noteId, result).catch((e) => console.warn("drug results not saved", e));
    return result;
  },

  async saveDrugResults(noteId: string, result: DrugCheck): Promise<void> {
    await api.post("update-clinical-note", { id: noteId, drug_interaction_results: result });
  },
};
