export * from './schema';
import {
  CaseCollections,
  EvidenceKind,
} from './schema';

export type UserRole = 'investigator' | 'user';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  badgeNumber?: string;
  department?: string;
  avatarInitials: string;
}

export interface EvidenceUiMeta {
  evidenceId: string;
  caseId: string;
  uploadedBy: string;
  uploadedByRole: UserRole;
  fileExtension: string;
  fileSize: string;
  source: string;
  uploadDate: string;
  description: string;
  duplicateOf?: string;
  previewUrl?: string;
  artworkKey?:
    | 'suspect'
    | 'audio'
    | 'cctv'
    | 'call_log'
    | 'chat'
    | 'vehicle'
    | 'location'
    | 'newspaper'
    | 'folder';
  imageMeta?: {
    resolution: string;
    cameraMeta: string;
    extractedText: string[];
    detectedObjects: Array<{ label: string; confidence: number; region: string }>;
  };
  videoMeta?: {
    duration: string;
    fps: number;
    frames: Array<{
      timestamp: string;
      caption: string;
      objects: string[];
      highlight?: boolean;
    }>;
  };
  audioMeta?: {
    duration: string;
    sampleRate: string;
  };
}

export interface CaseRecord {
  id: string;
  dbName: string; // inv_{investigator_id}_{case_id}
  caseCode: string;
  name: string;
  createdDate: string;
  status: 'Active' | 'Under Review' | 'Urgent' | 'Closed';
  leadInvestigator: string;
  location: string;
  collections: CaseCollections;
  evidenceMeta: Record<string, EvidenceUiMeta>;
  faceEvidenceMap: Record<string, string>; // face._id -> evidence._id
  nodePositions: Record<string, { x: number; y: number }>;
}

/** Legacy-compatible Correlation & Insight types preserved for untouched pages */
export interface CorrelationItem {
  id: string;
  caseId: string;
  title: string;
  category:
    | 'Shared Phone Number'
    | 'Repeated Name'
    | 'Related Location'
    | 'Overlapping Timestamp'
    | 'Repeated Vehicle';
  entities: string[];
  supportingEvidenceIds: string[];
  timestamps: string[];
  confidence: number;
  origin: 'AI Suggested' | 'Investigator Confirmed';
  status: 'unverified' | 'confirmed' | 'rejected';
  summary: string;
  graphNodeIds: string[];
}

export interface InsightItem {
  id: string;
  caseId: string;
  severity: 'High Lead' | 'Gap Detected' | 'Timeline Overlap' | 'Entity Cluster';
  title: string;
  description: string;
  supportingEvidenceIds: string[];
  status: 'pending_review' | 'verified' | 'dismissed';
  recommendedAction: string;
}

export interface ActivityEvent {
  id: string;
  caseId?: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
  kind: 'upload' | 'analysis' | 'correlation' | 'verification' | 'case';
}

export const SCHEMA_EVIDENCE_KINDS: EvidenceKind[] = [
  'image',
  'video',
  'transactions',
  'calllog',
  'chat',
  'audio',
];
