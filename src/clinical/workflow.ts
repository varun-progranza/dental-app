/**
 * In-progress note workflow shared by the Notes screen and the Treatment Planning screen
 * (web keeps this state in pages/Index.tsx). Kept in memory only; the server copy is the
 * saved clinical note and treatment plan.
 */
import { useSyncExternalStore } from "react";
import type { ClinicalJson, Template, ToothSystem } from "./types";
import type { DrugCheck, SuggestedCode, TreatmentItem } from "../services/treatment";

export interface Workflow {
  noteId: string | null;
  formattedNote: string;
  clinicalJson: ClinicalJson | null;
  template: Template;
  toothSystem: ToothSystem;
  suggestedCodes: SuggestedCode[];
  treatmentPlanId: string | null;
  treatmentItems: TreatmentItem[];
  codesGenerated: boolean;
  drugs: DrugCheck | null;
  /** Bumped by Save & Finish so the Notes screen clears itself. */
  finishedNonce: number;
}

const initial = (): Workflow => ({
  noteId: null,
  formattedNote: "",
  clinicalJson: null,
  template: "SOAP",
  toothSystem: "FDI",
  suggestedCodes: [],
  treatmentPlanId: null,
  treatmentItems: [],
  codesGenerated: false,
  drugs: null,
  finishedNonce: 0,
});

let state: Workflow = initial();
const listeners = new Set<() => void>();

export const workflow = {
  get: () => state,
  set(patch: Partial<Workflow>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  /** A new or re-formatted note invalidates the plan, codes and drug check derived from the old one. */
  startNote(patch: Pick<Workflow, "noteId" | "formattedNote" | "clinicalJson" | "template" | "toothSystem">) {
    const sameNote = patch.noteId === state.noteId && patch.clinicalJson === state.clinicalJson;
    workflow.set(
      sameNote
        ? patch
        : { ...patch, suggestedCodes: [], treatmentPlanId: sameNoteId(patch.noteId) ? state.treatmentPlanId : null, treatmentItems: [], codesGenerated: false, drugs: null },
    );
  },
  reset(finished = false) {
    state = { ...initial(), finishedNonce: state.finishedNonce + (finished ? 1 : 0) };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
// Re-formatting keeps the same note; reuse its plan id so we update rather than create a duplicate plan.
const sameNoteId = (id: string | null) => !!id && id === state.noteId;

export function useWorkflow(): Workflow {
  return useSyncExternalStore(workflow.subscribe, workflow.get);
}
