/**
 * Data for the Notes screen: patients and the user's recording-guide
 * templates (stored in profile preferences, same as the web app).
 * Creating or editing guide templates is web-only.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "./api";
import type { Patient } from "./dashboard";
import type { ClinicalJson, ToothSystem } from "../clinical/types";
import { formatClinicalJsonToNote } from "../clinical/formatClinicalJson";

export type NoteTemplate = "SOAP" | "DARE" | "APIE";
export const NOTE_TEMPLATES: { value: NoteTemplate; label: string }[] = [
  { value: "SOAP", label: "SOAP" },
  { value: "DARE", label: "DARE" },
  { value: "APIE", label: "APIE / Narrative" },
];

export interface RecordingGuide {
  id: string;
  name: string;
  guidelines: string;
}

/** The web app's built-in guides, used when the user hasn't saved their own. */
export const DEFAULT_GUIDES: RecordingGuide[] = [
  {
    id: "default-dare",
    name: "DARE Note",
    guidelines: `D – Document: Describe the patient's chief complaint, symptoms, and relevant history in their own words.

A – Assess: Note your clinical findings, examination results, radiographic observations, and differential diagnosis.

R – Recommended: State the recommended treatment plan, including specific procedures, tooth numbers, and surfaces.

E – Explained: Confirm consent discussion — what was explained to the patient and their understanding.

Tips: Include tooth numbers and surfaces (e.g., tooth 14, MOD). Note materials used. Record any changes to the plan.`,
  },
  {
    id: "default-soap",
    name: "SOAP Note",
    guidelines: `S – Subjective: Chief complaint, pain level (0–10), location, duration, and relevant history updates.

O – Objective: Clinical findings — soft tissue, hard tissue, periodontal status, radiographic findings, vitality tests.

A – Assessment: Diagnosis or differential diagnosis. Note urgent or emerging concerns.

P – Plan: Treatment performed today and future plan. Include tooth numbers, surfaces, materials, anesthesia used, and referrals.

Tips: State pain level numerically. Mention whether treatment was completed or requires follow-up.`,
  },
  {
    id: "default-perio",
    name: "Periodontal Exam",
    guidelines: `Probing depths: 6-point probing per tooth (DB, B, MB, DL, L, ML)
Bleeding on probing: Note affected sites
Furcation: Grade I/II/III by location
Mobility: Grade 0–3
Recession: mm from CEJ
Bone levels: Horizontal vs. vertical loss on radiographs
Plaque/calculus: Distribution and severity
Gingival description: Color, contour, consistency

Diagnosis: Classify per 2018 AAP guidelines (e.g., Stage II Grade B generalized periodontitis)
Plan: SRP, maintenance interval, referral if indicated`,
  },
  {
    id: "default-treatment-plan",
    name: "Treatment Plan Session",
    guidelines: `Chief Concern: Patient's primary reason for visit and goals.

Findings: Existing restorations, caries, periodontal status, occlusion, soft tissue.

Proposed Treatment (by priority):
1. Urgent/emergency needs
2. Periodontal stabilization
3. Restorative (list tooth numbers and procedure codes)
4. Elective/cosmetic

Alternatives Discussed: Options presented to patient.
Patient Decision: Agreed to, deferred, or declined.
Financial: Insurance and payment discussed.
Next Appointment: Specific procedure and area scheduled.`,
  },
];

/** Device-local UI preferences (the web keeps these in localStorage). */
const KEYS = {
  guideId: "nurvivo.recordingGuide.selected",
  guidePanel: "nurvivo.recordingGuide.panel", // "open" | "collapsed" | "dismissed"
} as const;
export type GuidePanelState = "open" | "collapsed" | "dismissed";

export const notesService = {
  async listPatients(): Promise<Patient[]> {
    const r = await api.get<{ patients: Patient[] }>("list-patients");
    return (r?.patients ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
  },

  /** Creates a patient from just a name (web: PatientSelector quick add). */
  async quickAddPatient(name: string): Promise<Patient> {
    const r = await api.post<Patient & { patient?: Patient }>("quick-add-patient", { name });
    const p = r?.id ? r : r?.patient;
    if (!p?.id) throw new Error("The patient couldn't be saved. Please try again.");
    return { id: p.id, name: p.name, created_at: p.created_at };
  },

  /** Recording guides and tooth numbering, both from profile preferences (as on web). */
  async loadPreferences(): Promise<{ guides: RecordingGuide[]; toothSystem: ToothSystem }> {
    const r = await api.get<{
      preferences?: { recording_guide_templates?: RecordingGuide[]; tooth_system?: ToothSystem } | null;
    }>("get-profile");
    const mine = r?.preferences?.recording_guide_templates ?? [];
    return { guides: mine.length ? mine : DEFAULT_GUIDES, toothSystem: r?.preferences?.tooth_system ?? "FDI" };
  },

  /**
   * Same two-pass pipeline as the web: process-transcription extracts clinical JSON
   * (with AI-written section text), then the note is assembled on-device.
   * Falls back to format-clinical-note if extraction fails.
   */
  async formatNote(
    transcription: string,
    template: NoteTemplate,
    toothSystem: ToothSystem,
  ): Promise<{ formattedNote: string; clinicalJson: ClinicalJson | null }> {
    try {
      const { clinicalJson } = await processTranscription(transcription, toothSystem);
      return { formattedNote: formatClinicalJsonToNote(clinicalJson, template, toothSystem), clinicalJson };
    } catch (e) {
      console.warn("process-transcription failed, using fallback formatter", e);
      const r = await api.post<{ formattedNote?: string; formatted_note?: string }>("format-clinical-note", {
        transcription,
        template,
      });
      const formattedNote = r?.formattedNote ?? r?.formatted_note ?? "";
      if (!formattedNote.trim()) throw new Error("The note came back empty. Please try again.");
      return { formattedNote, clinicalJson: null };
    }
  },

  /**
   * save-note-draft: creates a draft (no id) or updates it (with id). Safe to retry with an id.
   * Same body as the web (lib/noteDraftStatus.ts buildDraftPayload).
   */
  async saveDraft(d: { id: string | null; transcription: string; formattedNote?: string; template: NoteTemplate; patientId: string | null }): Promise<string> {
    const r = await api.post<{ draft?: { id: string } }>("save-note-draft", {
      ...(d.id ? { id: d.id } : {}),
      transcription: d.transcription,
      ...(d.formattedNote?.trim() ? { formatted_note: d.formattedNote } : {}),
      template: d.template,
      patient_id: d.patientId,
    });
    if (!r?.draft?.id) throw new Error("The draft couldn't be saved.");
    return r.draft.id;
  },

  /**
   * Creates the note the first time, then updates it in place.
   * The first save always goes through a draft and is finalised with draft_id, so retrying it
   * returns the already-final note instead of creating a duplicate (API answers, section 2).
   * Returns the note id (the draft's id once finalised).
   */
  async saveNote(input: SaveNoteInput, existingId: string | null, draftId: string | null = null): Promise<string> {
    if (existingId) {
      // API Gateway only exposes GET/POST; the web maps its PUT to this POST route.
      await api.post("update-clinical-note", {
        id: existingId,
        template: input.template,
        formatted_note: input.formattedNote,
        ...(input.transcription.trim() ? { transcription: input.transcription } : {}),
        clinical_json: input.clinicalJson,
      });
      return existingId;
    }
    const draft = await notesService.saveDraft({
      id: draftId,
      transcription: input.transcription,
      formattedNote: input.formattedNote,
      template: input.template,
      patientId: input.patientId,
    });
    const r = await api.post<{ clinical_note_id?: string; note?: { id: string } }>("save-clinical-note", {
      draft_id: draft,
      transcription: input.transcription,
      formatted_note: input.formattedNote,
      template: input.template,
      patient_id: input.patientId ?? undefined,
      clinical_json: input.clinicalJson ?? undefined,
      // Recording consent; only true once the app records audio and the dentist confirms consent.
      patientConsentGiven: false,
    });
    const id = r?.clinical_note_id ?? r?.note?.id;
    if (!id) throw new Error("The note couldn't be saved. Please try again.");
    // The server writes the create audit log itself (API answers, PHI audit).
    return id;
  },

  /** Only the owner can sign, only a final note; repeat calls are safe (API answers 3.7). */
  async signNote(noteId: string): Promise<{ signedAt: string; signedByName: string }> {
    const r = await api.post<{ signedAt: string; signedByName: string }>("sign-clinical-note", { noteId });
    return { signedAt: r?.signedAt ?? new Date().toISOString(), signedByName: r?.signedByName ?? "" };
  },

  getSelectedGuideId: () => AsyncStorage.getItem(KEYS.guideId),
  setSelectedGuideId: (id: string | null) =>
    id ? AsyncStorage.setItem(KEYS.guideId, id) : AsyncStorage.removeItem(KEYS.guideId),
  getGuidePanel: async () => ((await AsyncStorage.getItem(KEYS.guidePanel)) as GuidePanelState | null) ?? "open",
  setGuidePanel: (s: GuidePanelState) => AsyncStorage.setItem(KEYS.guidePanel, s),
};

export interface SaveNoteInput {
  transcription: string;
  formattedNote: string;
  template: NoteTemplate;
  clinicalJson: ClinicalJson | null;
  patientId: string | null;
}

/** Whole-appointment transcripts outlast API Gateway's 29 s limit, so they run as a polled job (web: utils/noteJob.ts). */
const LONG_TRANSCRIPT_CHARS = 8_000;
/** API answers: poll no faster than every 5 s. */
const POLL_INTERVAL_MS = 5_000;
const POLL_TIMEOUT_MS = 6 * 60_000;

interface ProcessResult {
  clinicalJson: ClinicalJson;
}
interface JobStatus {
  jobId: string;
  status: "IN_PROGRESS" | "COMPLETED" | "FAILED";
  result?: ProcessResult;
  error?: string;
}

async function processTranscription(transcription: string, toothSystem: ToothSystem): Promise<ProcessResult> {
  const body = { transcription, tooth_system: toothSystem };
  if (transcription.length <= LONG_TRANSCRIPT_CHARS) {
    const r = await api.post<ProcessResult>("process-transcription", body);
    if (!r?.clinicalJson) throw new Error("No clinical data returned");
    return r;
  }
  const started = await api.post<JobStatus>("process-transcription", { action: "start", ...body });
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((res) => setTimeout(res, POLL_INTERVAL_MS));
    const job = await api.post<JobStatus>("process-transcription", { action: "status", jobId: started.jobId });
    if (job.status === "COMPLETED" && job.result) return job.result;
    if (job.status === "FAILED") throw new Error(job.error || "Note generation failed");
  }
  throw new Error("Note generation is taking too long. Please try again.");
}
