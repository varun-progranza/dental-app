/**
 * Clinical JSON returned by process-transcription.
 * Copied from the web app (frontend/src/components/VoiceRecorder.tsx); keep the two in sync.
 */
export interface PeriodontalProbing {
  tooth_fdi: string;                      // FDI tooth number (11-48)
  buccal_pd: [number, number, number];    // Probing Depth: [Distal, Mid, Mesial]
  palatal_pd: [number, number, number];   // Probing Depth: [Distal, Mid, Mesial] (lingual for lower)
  buccal_gm: [number, number, number];    // Gingival Margin: [Distal, Mid, Mesial]
  palatal_gm: [number, number, number];   // Gingival Margin: [Distal, Mid, Mesial] (lingual for lower)
}

export interface ClinicalJson {
  // Metadata
  clinician_name: string | null;
  extraction_confidence: number; // 0-1 score
  warnings: string[]; // Any extraction issues
  
  // Layer 1: Structured Data (for features like drug interactions, ODA codes)
  chief_complaint: string | null;
  reason_for_visit: string | null;
  medical_conditions: string[]; // Flattened from nested object
  surgical_history: string[]; // Past surgeries (separate from ongoing conditions)
  dental_history: string[];
  social_history: string | null;
  
  patient_medications: string[]; // What patient is currently taking
  prescribed_medications: Array<{ 
    name: string; 
    dosage: string | null; 
    frequency: string | null; 
    duration: string | null 
  }>; // What we're prescribing
  allergies: string[];
  
  extra_oral_findings: string[];
  soft_tissue_findings: string[];
  hard_tissue_findings: Array<{ 
    tooth_fdi: string | null; // null for arch-level findings
    finding: string 
  }>;
  
  // Periodontal probing data
  periodontal_probing: PeriodontalProbing[];
  
  procedures_performed: Array<{ 
    procedure_name: string; 
    tooth_fdi: string | null; 
    surface: string | null; 
    details: string | null 
  }>;
  procedures_recommended: Array<{ 
    procedure_name: string; 
    tooth_fdi: string | null; 
    urgency: string | null 
  }>;
  
  diagnoses: string[];
  prognosis: string | null;
  anesthesia_used: string[];
  materials_used: string[];
  risk_factors: string[];
  follow_up: string | null;
  post_op_instructions: string[];
  patient_education: string[];
  informed_consent: string | null;
  referrals: string[];
  
  // Layer 2: AI-Generated Section Text (for display - no "Tooth null" issues!)
  subjective_text: string;
  objective_text: string;
  assessment_text: string;
  plan_text: string;
}

export type ToothSystem = "FDI" | "Universal";
export type Template = "SOAP" | "DARE" | "APIE" | "HPI" | "COLDSP";

export interface ToothFinding {
  tooth_fdi: string;
  finding: string;
  type: "caries" | "procedure" | "condition" | "extraction" | "crown" | "other";
  surface?: string | null;
}
