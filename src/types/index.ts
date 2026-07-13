export interface Patient {
  id: string;
  name: string;
  age?: number;
  gender?: string;
}

export interface NoteTemplate {
  id: string;
  name: string;
}

export interface Specialty {
  id: string;
  name: string;
}

export interface SOAPNote {
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
}

export interface RecordingGuide {
  title: string;
  items: string[];
}

export interface ClinicalAdvisor {
  incidentToBilling?: string;
  revenueImpact?: string;
}
