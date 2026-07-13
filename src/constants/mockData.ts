import { Patient, NoteTemplate, Specialty, RecordingGuide, ClinicalAdvisor } from '../types';

export const MOCK_PATIENTS: Patient[] = [
  { id: '1', name: 'John Doe', age: 35, gender: 'Male' },
  { id: '2', name: 'Jane Smith', age: 42, gender: 'Female' },
  { id: '3', name: 'Robert Johnson', age: 28, gender: 'Male' },
];

export const MOCK_TEMPLATES: NoteTemplate[] = [
  { id: '1', name: 'General Consultation' },
  { id: '2', name: 'Dental Cleaning' },
  { id: '3', name: 'Root Canal' },
  { id: '4', name: 'Extraction' },
];

export const MOCK_SPECIALTIES: Specialty[] = [
  { id: '1', name: 'General Dentistry' },
  { id: '2', name: 'Orthodontics' },
  { id: '3', name: 'Endodontics' },
  { id: '4', name: 'Periodontics' },
];

export const RECORDING_GUIDE: RecordingGuide = {
  title: 'Recording Guide',
  items: [
    'State patient name and ID',
    'Describe chief complaint',
    'Include relevant medical history',
    'Document examination findings',
    'Note treatment recommendations',
  ],
};

export const MOCK_CLINICAL_ADVISOR: ClinicalAdvisor = {
  incidentToBilling: 'Incident-to requirements met',
  revenueImpact: 'Estimated revenue: $150-200',
};
