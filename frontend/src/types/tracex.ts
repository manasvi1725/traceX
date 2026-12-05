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

export type EvidenceCategory =
  | 'audio'
  | 'image'
  | 'video'
  | 'document'
  | 'call_log'
  | 'chat';

export type ProcessingStatus = 'processed' | 'pending' | 'flagged' | 'unverified';

export interface ExtractedEntity {
  id: string;
  type: 'person' | 'phone' | 'location' | 'vehicle' | 'timestamp' | 'keyword';
  value: string;
  confidence: number;
  verified: boolean;
}

export interface AudioAnalysis {
  duration: string;
  sampleRate: string;
  transcript: Array<{
    time: string;
    speaker: string;
    text: string;
    flagged?: boolean;
  }>;
}

export interface ImageAnalysis {
  resolution: string;
  cameraMeta: string;
  detectedObjects: Array<{ label: string; confidence: number; region: string }>;
  extractedText: string[];
  faceDetected: boolean;
  faceVerificationNote?: string;
  linkedSuspectId?: string;
}

export interface VideoAnalysis {
  duration: string;
  fps: number;
  frames: Array<{
    timestamp: string;
    caption: string;
    objects: string[];
    highlight?: boolean;
  }>;
}

export interface ChatAnalysis {
  platform: string;
  participants: string[];
  keywords: string[];
  messages: Array<{
    id: string;
    sender: string;
    phone?: string;
    time: string;
    text: string;
    flagged?: boolean;
  }>;
}

export interface CallLogAnalysis {
  totalCalls: number;
  records: Array<{
    id: string;
    caller: string;
    receiver: string;
    durationSec: number;
    timestamp: string;
    tower: string;
    flagged?: boolean;
  }>;
  frequencySummary: Array<{ label: string; count: number }>;
}

export interface DocumentAnalysis {
  pageCount: number;
  excerpt: string;
  highlights: string[];
}

export interface EvidenceItem {
  id: string;
  caseId: string;
  uploadedBy: string;
  uploadedByRole: UserRole;
  fileName: string;
  fileExtension: string;
  fileSize: string;
  category: EvidenceCategory;
  source: string;
  uploadDate: string;
  status: ProcessingStatus;
  description: string;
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
  extractedEntities: ExtractedEntity[];
  audioAnalysis?: AudioAnalysis;
  imageAnalysis?: ImageAnalysis;
  videoAnalysis?: VideoAnalysis;
  chatAnalysis?: ChatAnalysis;
  callLogAnalysis?: CallLogAnalysis;
  documentAnalysis?: DocumentAnalysis;
}

export interface InvestigationCase {
  id: string;
  caseCode: string;
  name: string;
  createdDate: string;
  status: 'Active' | 'Under Review' | 'Urgent' | 'Closed';
  leadInvestigator: string;
  summary: string;
  location: string;
  evidenceIds: string[];
  suspectIds: string[];
}

export interface SuspectProfile {
  id: string;
  label: string;
  realName?: string;
  identityStatus: 'verified' | 'unidentified' | 'proposed';
  proposedName?: string;
  riskLevel: 'High' | 'Medium' | 'Low';
  phoneNumbers: string[];
  associatedEvidenceIds: string[];
  relatedLocations: string[];
  notes: string;
  portraitTone: 'slate' | 'amber' | 'crimson' | 'navy';
  timeline: Array<{
    time: string;
    event: string;
    evidenceId: string;
  }>;
}

export type GraphNodeKind =
  | 'suspect'
  | 'phone'
  | 'location'
  | 'vehicle'
  | 'image'
  | 'video'
  | 'audio'
  | 'message'
  | 'call'
  | 'event'
  | 'document';

export interface GraphNodePayload {
  id: string;
  kind: GraphNodeKind;
  label: string;
  subtitle?: string;
  verified: boolean;
  caseId: string;
  linkedId?: string;
  position: { x: number; y: number };
  details: string;
}

export interface GraphEdgePayload {
  id: string;
  source: string;
  target: string;
  label: string;
  verified: boolean;
  supportingEvidenceId: string;
  confidence: number;
  notes: string;
}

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
