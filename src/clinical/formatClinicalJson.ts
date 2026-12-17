/**
 * Turns process-transcription clinical JSON into a SOAP / DARE / APIE note.
 * Ported verbatim from the web app (frontend/src/utils/formatClinicalJson.ts) so
 * mobile and web produce identical notes; keep the two in sync.
 */
import type { ClinicalJson, PeriodontalProbing, Template, ToothFinding, ToothSystem } from "./types";

/**
 * Strips SOAP section headings from formatted note for clean copy
 * Removes: **S (Subjective):** etc. and bold markers from subsections
 */
export function stripSoapHeadings(note: string): string {
  if (!note) return '';
  
  return note
    // Remove main section headers like **S (Subjective):** or **P (Plan):**
    .replace(/^\*\*[A-Z]\s*\([^)]*\):\*\*\s*$/gm, '')
    // Remove subsection bold markers but keep the text
    .replace(/\*\*([^*]+):\*\*/g, '$1:')
    // Clean up multiple blank lines
    .replace(/\n{3,}/g, '\n\n')
    // Trim leading/trailing whitespace
    .trim();
}

/**
 * Normalizes clinical JSON to handle both OLD nested schema and NEW flat schema
 * This ensures backward compatibility during the transition period
 */
function normalizeJson(json: any): ClinicalJson {
  if (!json) return {} as ClinicalJson;
  
  // Handle OLD nested medical_history schema → NEW flat fields
  const oldMedHistory = json.medical_history || {};
  const oldObjective = json.objective || {};
  const oldSubjective = json.subjective || {};
  const oldPlan = json.plan || {};
  
  return {
    // Metadata
    clinician_name: json.clinician_name || null,
    extraction_confidence: json.extraction_confidence ?? 1,
    warnings: json.warnings || [],
    
    // Layer 1: Structured Data - prioritize new flat schema, fallback to old nested
    chief_complaint: json.chief_complaint || oldSubjective.chief_complaint || null,
    reason_for_visit: json.reason_for_visit || oldSubjective.reason_for_visit || null,
    
    // Medical conditions: new flat array OR old nested conditions
    medical_conditions: json.medical_conditions || 
      oldMedHistory.conditions || 
      (Array.isArray(oldMedHistory) ? oldMedHistory : []),
    
    // Surgical history: past surgeries (separate from ongoing conditions)
    surgical_history: json.surgical_history || oldMedHistory.surgical_history || [],
    
    dental_history: json.dental_history || oldMedHistory.dental_history || [],
    social_history: json.social_history || oldMedHistory.social_history || oldSubjective.social_history || null,
    
    // Medications: new schema separates patient vs prescribed
    patient_medications: json.patient_medications || 
      json.current_medications || 
      oldMedHistory.medications || 
      [],
    prescribed_medications: json.prescribed_medications || 
      (json.medications_prescribed ? json.medications_prescribed.map((m: any) => 
        typeof m === 'string' ? { name: m, dosage: null, frequency: null, duration: null } : m
      ) : []) ||
      [],
    
    allergies: json.allergies || oldMedHistory.allergies || [],
    
    // Findings: new flat arrays OR old nested objective
    extra_oral_findings: json.extra_oral_findings || oldObjective.extra_oral_findings || [],
    soft_tissue_findings: json.soft_tissue_findings || oldObjective.soft_tissue_findings || [],
    hard_tissue_findings: json.hard_tissue_findings || oldObjective.hard_tissue_findings || [],
    
    // Procedures
    procedures_performed: json.procedures_performed || oldPlan.procedures_performed || [],
    procedures_recommended: json.procedures_recommended || oldPlan.procedures_recommended || [],
    
    // Other clinical data
    diagnoses: json.diagnoses || oldObjective.diagnoses || [],
    prognosis: json.prognosis || oldPlan.prognosis || null,
    anesthesia_used: json.anesthesia_used || json.local_anesthesia || [],
    materials_used: json.materials_used || [],
    risk_factors: json.risk_factors || [],
    follow_up: json.follow_up || oldPlan.follow_up || null,
    
    // Additional plan fields
    post_op_instructions: json.post_op_instructions || oldPlan.post_op_instructions || [],
    referrals: json.referrals || oldPlan.referrals || [],
    patient_education: json.patient_education || oldPlan.patient_education || [],
    informed_consent: json.informed_consent || oldPlan.informed_consent || null,
    
    // Periodontal probing
    periodontal_probing: json.periodontal_probing || [],
    
    // Layer 2: Section Text (only in new schema)
    subjective_text: json.subjective_text || '',
    objective_text: json.objective_text || '',
    assessment_text: json.assessment_text || '',
    plan_text: json.plan_text || '',
  } as ClinicalJson;
}

// Tooth name lookup for human-readable output
const TOOTH_POSITIONS: Record<string, string> = {
  '1': 'Central Incisor',
  '2': 'Lateral Incisor', 
  '3': 'Canine',
  '4': '1st Premolar',
  '5': '2nd Premolar',
  '6': '1st Molar',
  '7': '2nd Molar',
  '8': '3rd Molar'
};

const QUADRANT_ABBREVS: Record<string, string> = {
  '1': 'UR',
  '2': 'UL',
  '3': 'LL',
  '4': 'LR'
};

function getToothDisplayName(fdi: string): string {
  if (!fdi || fdi.length !== 2) return `Tooth ${fdi}`;
  const quadrantAbbrev = QUADRANT_ABBREVS[fdi[0]] || '';
  const positionName = TOOTH_POSITIONS[fdi[1]] || '';
  return `Tooth ${fdi} (${quadrantAbbrev} ${positionName})`;
}

/**
 * Formats periodontal probing data for display in clinical notes
 */
function formatPeriodontalProbing(probing: PeriodontalProbing[]): string {
  if (!probing || probing.length === 0) return '';
  
  const quadrantLabels: Record<string, string> = {
    '1': 'Quadrant 1 (Upper Right)',
    '2': 'Quadrant 2 (Upper Left)',
    '3': 'Quadrant 3 (Lower Left)',
    '4': 'Quadrant 4 (Lower Right)'
  };
  
  const probingByQuadrant: Record<string, string[]> = { '1': [], '2': [], '3': [], '4': [] };
  
  probing.forEach(p => {
    if (!p.tooth_fdi) return;
    const quadrant = p.tooth_fdi.charAt(0);
    if (!probingByQuadrant[quadrant]) return;
    
    const surfaceLabel = parseInt(quadrant) <= 2 ? 'Palatal' : 'Lingual';
    const toothName = getToothDisplayName(p.tooth_fdi);
    
    let line = `  ${toothName}: Buccal PD [${p.buccal_pd.join('-')}] | ${surfaceLabel} PD [${p.palatal_pd.join('-')}]`;
    
    // Add GM if non-zero
    const hasGM = p.buccal_gm.some(v => v !== 0) || p.palatal_gm.some(v => v !== 0);
    if (hasGM) {
      line += `\n    GM: Buccal [${p.buccal_gm.join('-')}] | ${surfaceLabel} [${p.palatal_gm.join('-')}]`;
    }
    
    probingByQuadrant[quadrant].push(line);
  });
  
  const sections = Object.entries(probingByQuadrant)
    .filter(([, teeth]) => teeth.length > 0)
    .map(([q, teeth]) => `${quadrantLabels[q]}:\n${teeth.join('\n')}`)
    .join('\n\n');
  
  return sections ? `**Periodontal Probing:**\n${sections}` : '';
}

/**
 * Client-side SOAP/DARE/APIE formatter using AI-generated section text
 * PRIMARY PATH: Uses AI-generated subjective_text, objective_text, etc.
 * FALLBACK PATH: Reconstructs from structured fields for backward compatibility
 */
export function formatClinicalJsonToNote(
  json: ClinicalJson,
  template: Template,
  toothSystem: ToothSystem = 'FDI'
): string {
  // Normalize to handle both old and new schemas
  const normalizedJson = normalizeJson(json);

  let note: string;
  switch (template) {
    case "SOAP":
      note = formatToSOAP(normalizedJson);
      break;
    case "DARE":
      note = formatToDARE(normalizedJson);
      break;
    case "APIE":
      note = formatToAPIE(normalizedJson);
      break;
    case "HPI":
      note = formatToHPI(normalizedJson);
      break;
    case "COLDSP":
      note = formatToCOLDSP(normalizedJson);
      break;
    default:
      note = formatToSOAP(normalizedJson);
  }

  // DEF-00324: do NOT re-map "#NN" in the note. The AI prose keeps the tooth
  // numbers exactly as the clinician dictated them (in their own numbering
  // system), so converting FDI→Universal here rewrote dictated #26/#27 as
  // #14/#15. `toothSystem` is still accepted for API compatibility.
  void toothSystem;
  return note;
}

// ============================================================
// SOAP FORMAT - Primary template
// ============================================================
function formatToSOAP(json: ClinicalJson): string {
  const sections: string[] = [];
  
  // Header - Clinician Name
  if (json.clinician_name) {
    sections.push(`**Clinician:** ${json.clinician_name}\n`);
  }
  
  // PRIMARY PATH: Use AI-generated section text (no "Tooth null" issues!)
  const hasAIGeneratedText = json.subjective_text || json.objective_text || json.assessment_text || json.plan_text;
  
  if (hasAIGeneratedText) {
    if (json.subjective_text) {
      sections.push(`**S (Subjective):**\n${json.subjective_text}`);
    }
    if (json.objective_text) {
      sections.push(`**O (Objective):**\n${json.objective_text}`);
    }
    if (json.assessment_text) {
      sections.push(`**A (Assessment):**\n${json.assessment_text}`);
    }
    if (json.plan_text) {
      sections.push(`**P (Plan):**\n${json.plan_text}`);
    }
    
    return sections.join('\n\n');
  }
  
  // FALLBACK PATH: Reconstruct from structured fields (backward compatibility)
  return formatToSOAPLegacy(json);
}

// ============================================================
// LEGACY SOAP FORMATTER (Backward compatibility + "Tooth null" fix)
// ============================================================
function formatToSOAPLegacy(json: ClinicalJson): string {
  const sections: string[] = [];
  
  // Header
  if (json.clinician_name) {
    sections.push(`**Clinician:** ${json.clinician_name}\n`);
  }
  
  // SUBJECTIVE
  const subjective: string[] = [];
  if (json.chief_complaint) {
    subjective.push(`**Chief Complaint:** ${json.chief_complaint}`);
  }
  if (json.reason_for_visit && json.reason_for_visit !== json.chief_complaint) {
    subjective.push(`**Reason for Visit:** ${json.reason_for_visit}`);
  }
  if (json.dental_history && json.dental_history.length > 0) {
    subjective.push(`**Dental History:** ${Array.isArray(json.dental_history) ? json.dental_history.join(', ') : json.dental_history}`);
  }
  if (json.medical_conditions && json.medical_conditions.length > 0) {
    subjective.push(`**Medical History:** ${json.medical_conditions.join(', ')}`);
  }
  if (json.surgical_history && json.surgical_history.length > 0) {
    subjective.push(`**Surgical History:** ${json.surgical_history.join(', ')}`);
  }
  if (json.patient_medications && json.patient_medications.length > 0) {
    subjective.push(`**Current Medications:** ${json.patient_medications.join(', ')}`);
  }
  if (json.allergies && json.allergies.length > 0) {
    subjective.push(`**Allergies:** ${json.allergies.join(', ')}`);
  }
  if (json.social_history) {
    subjective.push(`**Social History:** ${json.social_history}`);
  }
  
  if (subjective.length > 0) {
    sections.push(`**S (Subjective):**\n${subjective.join('\n')}`);
  }
  
  // OBJECTIVE
  const objective: string[] = [];
  if (json.extra_oral_findings && json.extra_oral_findings.length > 0) {
    objective.push(`**Extra-oral Exam:** ${json.extra_oral_findings.join('; ')}`);
  }
  if (json.soft_tissue_findings && json.soft_tissue_findings.length > 0) {
    objective.push(`**Soft Tissue:** ${json.soft_tissue_findings.join('; ')}`);
  }
  if (json.hard_tissue_findings && json.hard_tissue_findings.length > 0) {
    // FIX: Handle null tooth_fdi properly - no more "Tooth null:"
    const findings = json.hard_tissue_findings
      .filter(f => f.finding) // Only include if there's a finding
      .map(f => f.tooth_fdi ? `Tooth ${f.tooth_fdi}: ${f.finding}` : f.finding)
      .join('; ');
    if (findings) {
      objective.push(`**Hard Tissue Findings:** ${findings}`);
    }
  }
  
  // Periodontal Probing
  if (json.periodontal_probing && json.periodontal_probing.length > 0) {
    const probingText = formatPeriodontalProbing(json.periodontal_probing);
    if (probingText) {
      objective.push(probingText);
    }
  }
  
  if (objective.length > 0) {
    sections.push(`**O (Objective):**\n${objective.join('\n')}`);
  }
  
  // ASSESSMENT
  const assessment: string[] = [];
  if (json.diagnoses && json.diagnoses.length > 0) {
    assessment.push(`**Diagnosis:** ${json.diagnoses.join('; ')}`);
  }
  if (json.prognosis) {
    assessment.push(`**Prognosis:** ${json.prognosis}`);
  }
  
  if (assessment.length > 0) {
    sections.push(`**A (Assessment):**\n${assessment.join('\n')}`);
  }
  
  // PLAN - Order: Recommended Treatment → Informed Consent → Procedures Performed → Rest
  const plan: string[] = [];
  
  // 1. Recommended Treatment (Treatment Options)
  if (json.procedures_recommended && json.procedures_recommended.length > 0) {
    const recs = json.procedures_recommended
      .map((p, i) => {
        const toothPart = p.tooth_fdi ? `Tooth ${p.tooth_fdi}: ` : '';
        const urgencyPart = p.urgency ? ` (${p.urgency})` : '';
        return `${i + 1}. ${toothPart}${p.procedure_name}${urgencyPart}`;
      })
      .join('\n');
    plan.push(`**Recommended Treatment:**\n${recs}`);
  }
  
  // 2. Informed Consent (after treatment options, before procedures)
  if (json.informed_consent) {
    plan.push(`**Informed Consent:** ${json.informed_consent}`);
  }
  
  // 3. Procedures Performed (Treatment Notes)
  if (json.procedures_performed && json.procedures_performed.length > 0) {
    const procs = json.procedures_performed
      .map((p, i) => {
        const toothPart = p.tooth_fdi ? `Tooth ${p.tooth_fdi}: ` : '';
        const detailsPart = p.details ? ` - ${p.details}` : '';
        return `${i + 1}. ${toothPart}${p.procedure_name}${detailsPart}`;
      })
      .join('\n');
    plan.push(`**Procedures Performed:**\n${procs}`);
  }
  
  // 4. Rest of Plan items
  if (json.anesthesia_used && json.anesthesia_used.length > 0) {
    plan.push(`**Anesthesia:** ${json.anesthesia_used.join(', ')}`);
  }
  if (json.materials_used && json.materials_used.length > 0) {
    plan.push(`**Materials:** ${json.materials_used.join(', ')}`);
  }
  if (json.prescribed_medications && json.prescribed_medications.length > 0) {
    const meds = json.prescribed_medications
      .map(m => `${m.name}${m.dosage ? ` ${m.dosage}` : ''}${m.frequency ? ` ${m.frequency}` : ''}${m.duration ? ` for ${m.duration}` : ''}`)
      .join('; ');
    plan.push(`**Prescriptions:** ${meds}`);
  }
  if (json.post_op_instructions && json.post_op_instructions.length > 0) {
    plan.push(`**Post-op Instructions:** ${json.post_op_instructions.join('; ')}`);
  }
  if (json.follow_up) {
    plan.push(`**Follow-up:** ${json.follow_up}`);
  }
  if (json.referrals && json.referrals.length > 0) {
    plan.push(`**Referrals:** ${json.referrals.join(', ')}`);
  }
  if (json.patient_education && json.patient_education.length > 0) {
    plan.push(`**Patient Education:** ${json.patient_education.join('; ')}`);
  }
  
  if (plan.length > 0) {
    sections.push(`**P (Plan):**\n${plan.join('\n')}`);
  }
  
  return sections.join('\n\n');
}

// ============================================================
// DARE FORMAT
// ============================================================
function formatToDARE(json: ClinicalJson): string {
  const sections: string[] = [];
  
  // PRIMARY PATH: Use AI-generated section text
  if (json.subjective_text || json.objective_text) {
    // DATA = Subjective + Objective
    const dataContent: string[] = [];
    if (json.subjective_text) dataContent.push(json.subjective_text);
    if (json.objective_text) dataContent.push(json.objective_text);
    if (dataContent.length > 0) {
      sections.push(`**D (Data):**\n${dataContent.join('\n\n')}`);
    }
    
    // ACTION = Plan (procedures performed)
    if (json.plan_text) {
      sections.push(`**A (Action):**\n${json.plan_text}`);
    }
    
    // RESPONSE = Assessment
    if (json.assessment_text) {
      sections.push(`**R (Response):**\n${json.assessment_text}`);
    }
    
    // EDUCATION from patient_education
    if (json.patient_education && json.patient_education.length > 0) {
      sections.push(`**E (Education):**\n${json.patient_education.join('\n')}`);
    }
    
    return sections.join('\n\n');
  }
  
  // FALLBACK: Reconstruct from structured data
  const data: string[] = [];
  if (json.chief_complaint) data.push(`Chief Complaint: ${json.chief_complaint}`);
  if (json.medical_conditions && json.medical_conditions.length > 0) data.push(`Medical History: ${json.medical_conditions.join(', ')}`);
  if (json.patient_medications && json.patient_medications.length > 0) data.push(`Medications: ${json.patient_medications.join(', ')}`);
  if (json.allergies && json.allergies.length > 0) data.push(`Allergies: ${json.allergies.join(', ')}`);
  if (json.hard_tissue_findings && json.hard_tissue_findings.length > 0) {
    const findings = json.hard_tissue_findings
      .filter(f => f.finding)
      .map(f => f.tooth_fdi ? `${f.tooth_fdi}: ${f.finding}` : f.finding)
      .join('; ');
    if (findings) data.push(`Clinical Findings: ${findings}`);
  }
  
  if (data.length > 0) sections.push(`**D (Data):**\n${data.join('\n')}`);
  
  const action: string[] = [];
  if (json.procedures_performed && json.procedures_performed.length > 0) {
    action.push(...json.procedures_performed.map(p => {
      const toothPart = p.tooth_fdi ? `Tooth ${p.tooth_fdi}: ` : '';
      return `${toothPart}${p.procedure_name}`;
    }));
  }
  if (json.anesthesia_used && json.anesthesia_used.length > 0) action.push(`Anesthesia: ${json.anesthesia_used.join(', ')}`);
  
  if (action.length > 0) sections.push(`**A (Action):**\n${action.join('\n')}`);
  
  const response: string[] = [];
  if (json.prognosis) response.push(`Patient Response: ${json.prognosis}`);
  if (json.post_op_instructions && json.post_op_instructions.length > 0) response.push(`Instructions Given: ${json.post_op_instructions.join('; ')}`);
  
  if (response.length > 0) sections.push(`**R (Response):**\n${response.join('\n')}`);
  
  const education: string[] = [];
  if (json.patient_education && json.patient_education.length > 0) education.push(...json.patient_education);
  if (json.procedures_recommended && json.procedures_recommended.length > 0) {
    education.push(`Recommended: ${json.procedures_recommended.map(p => p.procedure_name).join(', ')}`);
  }
  if (json.follow_up) education.push(`Follow-up: ${json.follow_up}`);
  
  if (education.length > 0) sections.push(`**E (Education):**\n${education.join('\n')}`);
  
  return sections.join('\n\n');
}

// ============================================================
// APIE FORMAT
// ============================================================
function formatToAPIE(json: ClinicalJson): string {
  const sections: string[] = [];
  
  // PRIMARY PATH: Use AI-generated section text
  if (json.assessment_text || json.plan_text) {
    if (json.assessment_text) {
      sections.push(`**A (Assessment):**\n${json.assessment_text}`);
    }
    if (json.plan_text) {
      sections.push(`**P (Plan):**\n${json.plan_text}`);
    }
    // Intervention from procedures
    if (json.procedures_performed && json.procedures_performed.length > 0) {
      const interventions = json.procedures_performed.map(p => {
        const toothPart = p.tooth_fdi ? `Tooth ${p.tooth_fdi}: ` : '';
        const detailsPart = p.details ? ` - ${p.details}` : '';
        return `${toothPart}${p.procedure_name}${detailsPart}`;
      });
      sections.push(`**I (Intervention):**\n${interventions.join('\n')}`);
    }
    // Evaluation
    const evaluation: string[] = [];
    if (json.prognosis) evaluation.push(`Prognosis: ${json.prognosis}`);
    if (json.follow_up) evaluation.push(`Follow-up: ${json.follow_up}`);
    if (evaluation.length > 0) {
      sections.push(`**E (Evaluation):**\n${evaluation.join('\n')}`);
    }
    
    return sections.join('\n\n');
  }
  
  // FALLBACK: Reconstruct from structured data
  const assessment: string[] = [];
  if (json.chief_complaint) assessment.push(`Chief Complaint: ${json.chief_complaint}`);
  if (json.diagnoses && json.diagnoses.length > 0) assessment.push(`Diagnosis: ${json.diagnoses.join('; ')}`);
  if (json.hard_tissue_findings && json.hard_tissue_findings.length > 0) {
    const findings = json.hard_tissue_findings
      .filter(f => f.finding)
      .map(f => f.tooth_fdi ? `${f.tooth_fdi}: ${f.finding}` : f.finding)
      .join('; ');
    if (findings) assessment.push(`Findings: ${findings}`);
  }
  
  if (assessment.length > 0) sections.push(`**A (Assessment):**\n${assessment.join('\n')}`);
  
  const plan: string[] = [];
  if (json.procedures_recommended && json.procedures_recommended.length > 0) {
    plan.push(...json.procedures_recommended.map(p => {
      const toothPart = p.tooth_fdi ? `Tooth ${p.tooth_fdi}: ` : '';
      return `${toothPart}${p.procedure_name}`;
    }));
  }
  if (json.prescribed_medications && json.prescribed_medications.length > 0) {
    plan.push(`Medications: ${json.prescribed_medications.map(m => m.name).join(', ')}`);
  }
  
  if (plan.length > 0) sections.push(`**P (Plan):**\n${plan.join('\n')}`);
  
  const intervention: string[] = [];
  if (json.procedures_performed && json.procedures_performed.length > 0) {
    intervention.push(...json.procedures_performed.map(p => {
      const toothPart = p.tooth_fdi ? `Tooth ${p.tooth_fdi}: ` : '';
      const detailsPart = p.details ? ` - ${p.details}` : '';
      return `${toothPart}${p.procedure_name}${detailsPart}`;
    }));
  }
  if (json.anesthesia_used && json.anesthesia_used.length > 0) intervention.push(`Anesthesia: ${json.anesthesia_used.join(', ')}`);
  if (json.materials_used && json.materials_used.length > 0) intervention.push(`Materials: ${json.materials_used.join(', ')}`);
  
  if (intervention.length > 0) sections.push(`**I (Intervention):**\n${intervention.join('\n')}`);
  
  const evaluation: string[] = [];
  if (json.prognosis) evaluation.push(`Prognosis: ${json.prognosis}`);
  if (json.post_op_instructions && json.post_op_instructions.length > 0) evaluation.push(`Post-op: ${json.post_op_instructions.join('; ')}`);
  if (json.follow_up) evaluation.push(`Follow-up: ${json.follow_up}`);
  
  if (evaluation.length > 0) sections.push(`**E (Evaluation):**\n${evaluation.join('\n')}`);
  
  return sections.join('\n\n');
}

// ============================================================
// HPI FORMAT
// ============================================================
function formatToHPI(json: ClinicalJson): string {
  const sections: string[] = [];
  
  // PRIMARY PATH: Use AI-generated section text
  if (json.subjective_text) {
    sections.push(`**History of Present Illness:**\n${json.subjective_text}`);
    
    // Past Medical History from structured
    const pmh: string[] = [];
    if (json.medical_conditions && json.medical_conditions.length > 0) pmh.push(`Conditions: ${json.medical_conditions.join(', ')}`);
    if (json.patient_medications && json.patient_medications.length > 0) pmh.push(`Medications: ${json.patient_medications.join(', ')}`);
    if (json.allergies && json.allergies.length > 0) pmh.push(`Allergies: ${json.allergies.join(', ')}`);
    if (pmh.length > 0) sections.push(`**Past Medical History:**\n${pmh.join('\n')}`);
    
    if (json.objective_text) {
      sections.push(`**Examination:**\n${json.objective_text}`);
    }
    
    if (json.assessment_text || json.plan_text) {
      const dx: string[] = [];
      if (json.assessment_text) dx.push(json.assessment_text);
      if (json.plan_text) dx.push(json.plan_text);
      sections.push(`**Diagnosis & Plan:**\n${dx.join('\n\n')}`);
    }
    
    return sections.join('\n\n');
  }
  
  // FALLBACK: Reconstruct from structured data
  const hpi: string[] = [];
  if (json.chief_complaint) hpi.push(`**Chief Complaint:** ${json.chief_complaint}`);
  if (json.dental_history && json.dental_history.length > 0) {
    hpi.push(`**History:** ${Array.isArray(json.dental_history) ? json.dental_history.join(', ') : json.dental_history}`);
  }
  
  if (hpi.length > 0) sections.push(`**History of Present Illness:**\n${hpi.join('\n')}`);
  
  const pmh: string[] = [];
  if (json.medical_conditions && json.medical_conditions.length > 0) pmh.push(`Conditions: ${json.medical_conditions.join(', ')}`);
  if (json.patient_medications && json.patient_medications.length > 0) pmh.push(`Medications: ${json.patient_medications.join(', ')}`);
  if (json.allergies && json.allergies.length > 0) pmh.push(`Allergies: ${json.allergies.join(', ')}`);
  
  if (pmh.length > 0) sections.push(`**Past Medical History:**\n${pmh.join('\n')}`);
  
  const exam: string[] = [];
  if (json.extra_oral_findings && json.extra_oral_findings.length > 0) exam.push(`Extra-oral: ${json.extra_oral_findings.join('; ')}`);
  if (json.soft_tissue_findings && json.soft_tissue_findings.length > 0) exam.push(`Intra-oral soft tissue: ${json.soft_tissue_findings.join('; ')}`);
  if (json.hard_tissue_findings && json.hard_tissue_findings.length > 0) {
    const findings = json.hard_tissue_findings
      .filter(f => f.finding)
      .map(f => f.tooth_fdi ? `${f.tooth_fdi}: ${f.finding}` : f.finding)
      .join('; ');
    if (findings) exam.push(`Hard tissue: ${findings}`);
  }
  
  if (exam.length > 0) sections.push(`**Examination:**\n${exam.join('\n')}`);
  
  const dx: string[] = [];
  if (json.diagnoses && json.diagnoses.length > 0) dx.push(`Diagnosis: ${json.diagnoses.join('; ')}`);
  if (json.procedures_performed && json.procedures_performed.length > 0) {
    dx.push(`Treatment: ${json.procedures_performed.map(p => p.procedure_name).join(', ')}`);
  }
  if (json.procedures_recommended && json.procedures_recommended.length > 0) {
    dx.push(`Recommended: ${json.procedures_recommended.map(p => p.procedure_name).join(', ')}`);
  }
  
  if (dx.length > 0) sections.push(`**Diagnosis & Plan:**\n${dx.join('\n')}`);
  
  return sections.join('\n\n');
}

// ============================================================
// COLDSP FORMAT
// ============================================================
function formatToCOLDSP(json: ClinicalJson): string {
  const sections: string[] = [];
  
  // PRIMARY PATH: Map AI-generated text to COLDSP sections
  if (json.subjective_text) {
    // Extract onset/duration from structured field or by scanning subjective_text
    const onset = (json as any).onset ||
      json.subjective_text?.match(/onset[:\s]+([^.\n]+)/i)?.[1]?.trim();
    const duration = (json as any).duration ||
      json.subjective_text?.match(/duration[:\s]+([^.\n]+)/i)?.[1]?.trim();

    // Character = Chief complaint nature
    if (json.chief_complaint) {
      sections.push(`**C (Character):**\nNature of complaint: ${json.chief_complaint}`);
    }

    // Onset
    sections.push(`**O (Onset):**\nOnset: ${onset || 'As reported by patient during history taking'}`);

    // Location from hard tissue findings
    if (json.hard_tissue_findings && json.hard_tissue_findings.length > 0) {
      const locations = json.hard_tissue_findings
        .filter(f => f.finding)
        .map(f => f.tooth_fdi ? `Tooth ${f.tooth_fdi}: ${f.finding}` : f.finding);
      if (locations.length > 0) {
        sections.push(`**L (Location):**\n${locations.join('\n')}`);
      }
    }

    // Duration
    sections.push(`**D (Duration):**\nDuration: ${duration || 'Per patient history'}`);
    
    // Severity = Assessment
    if (json.assessment_text) {
      sections.push(`**S (Severity):**\n${json.assessment_text}`);
    }
    
    // Plan
    if (json.plan_text) {
      sections.push(`**P (Plan):**\n${json.plan_text}`);
    }
    
    return sections.join('\n\n');
  }
  
  // FALLBACK: Reconstruct from structured data
  const fallbackOnset = (json as any).onset;
  const fallbackDuration = (json as any).duration;

  if (json.chief_complaint) {
    sections.push(`**C (Character):**\nNature of complaint: ${json.chief_complaint}`);
  }

  sections.push(`**O (Onset):**\nOnset: ${fallbackOnset || 'As reported by patient during history taking'}`);

  if (json.hard_tissue_findings && json.hard_tissue_findings.length > 0) {
    const locations = json.hard_tissue_findings
      .filter(f => f.finding)
      .map(f => f.tooth_fdi ? `Tooth ${f.tooth_fdi}: ${f.finding}` : f.finding);
    if (locations.length > 0) {
      sections.push(`**L (Location):**\n${locations.join('\n')}`);
    }
  }

  sections.push(`**D (Duration):**\nDuration: ${fallbackDuration || 'Per patient history'}`);
  
  const severity: string[] = [];
  if (json.diagnoses && json.diagnoses.length > 0) severity.push(`Clinical Assessment: ${json.diagnoses.join('; ')}`);
  if (json.prognosis) severity.push(`Prognosis: ${json.prognosis}`);
  if (severity.length > 0) {
    sections.push(`**S (Severity):**\n${severity.join('\n')}`);
  }
  
  const plan: string[] = [];
  if (json.procedures_performed && json.procedures_performed.length > 0) {
    plan.push(`Performed: ${json.procedures_performed.map(p => p.procedure_name).join(', ')}`);
  }
  if (json.procedures_recommended && json.procedures_recommended.length > 0) {
    plan.push(`Recommended: ${json.procedures_recommended.map(p => p.procedure_name).join(', ')}`);
  }
  if (json.prescribed_medications && json.prescribed_medications.length > 0) {
    plan.push(`Medications: ${json.prescribed_medications.map(m => m.name).join(', ')}`);
  }
  if (json.follow_up) plan.push(`Follow-up: ${json.follow_up}`);

  if (plan.length > 0) {
    sections.push(`**P (Plan):**\n${plan.join('\n')}`);
  }

  return sections.join('\n\n');
}

// Convert clinical JSON findings into tooth chart findings
export function extractToothFindings(clinicalJson: ClinicalJson | null | undefined): ToothFinding[] {
  if (!clinicalJson) return [];

  const findings: ToothFinding[] = [];

  // Hard tissue findings
  (clinicalJson.hard_tissue_findings || []).forEach(f => {
    if (!f.tooth_fdi) return;
    findings.push({
      tooth_fdi: f.tooth_fdi,
      finding: f.finding,
      type: classifyFindingType(f.finding),
    });
  });

  // Procedures performed — use classifyFindingType so a caries entry never shows as blue
  (clinicalJson.procedures_performed || []).forEach(p => {
    if (!p.tooth_fdi) return;
    const inferred = classifyFindingType(p.procedure_name);
    findings.push({
      tooth_fdi: p.tooth_fdi,
      finding: p.procedure_name + (p.details ? ` — ${p.details}` : ""),
      type: inferred === "caries" ? "caries" : "procedure",
      surface: p.surface,
    });
  });

  // Procedures recommended — not yet performed, but still tooth-level findings that
  // belong on the chart (e.g. a note that only plans a crown has no other tooth entries)
  (clinicalJson.procedures_recommended || []).forEach(p => {
    if (!p.tooth_fdi) return;
    const inferred = classifyFindingType(p.procedure_name);
    findings.push({
      tooth_fdi: p.tooth_fdi,
      finding: `${p.procedure_name} (recommended)`,
      type: inferred === "caries" ? "caries" : inferred,
    });
  });

  return findings;
}

function classifyFindingType(finding: string): ToothFinding["type"] {
  const text = finding.toLowerCase();
  if (/caries|decay|cavity/.test(text)) return "caries";
  if (/extraction|remove|exo/.test(text)) return "extraction";
  if (/crown|cap|onlay|inlay/.test(text)) return "crown";
  if (/filling|composite|amalgam|restoration|rct|root canal/.test(text)) return "procedure";
  return "condition";
}
