/**
 * Canonical TypeScript definitions matching EvidenceIntelligencePipelineSchema
 * Database naming convention: inv_{investigator_id}_{case_id}
 */

export type CaseType = 'general' | 'fraud_scam' | 'violent_crime';

export type EvidenceKind =
  | 'image'
  | 'video'
  | 'transactions'
  | 'calllog'
  | 'chat'
  | 'audio';

export type PipelineStage = 'registered' | 'perceived' | 'understood';

export type PersonRole = 'suspect' | 'victim' | 'witness' | 'unknown';

export type PersonStatus = 'identified' | 'unidentified' | 'unknown_confirmed';

export type IdentifierType = 'email' | 'handle' | 'ip' | 'domain' | 'device';

export type MessageChannel = 'chat' | 'email';

export type AccountType = 'bank' | 'upi' | 'crypto';

export type EdgeVerdict = 'supported' | 'weak' | 'contradicted';

export interface CaseContextDoc {
  _id: 'context';
  case_type: CaseType;
  incident_start: string;
  incident_end: string;
  amount_threshold?: number;
  case_summary?: string;
}

export interface EvidenceDoc {
  _id: string; // ^E[0-9]+$
  orig_name: string;
  kind: EvidenceKind;
  sha256: string; // ^[a-fA-F0-9]{64}$
  stage: PipelineStage;
}

export interface FaceDoc {
  _id: string; // ^F[0-9]+$
  person_id?: string | null; // ^P[0-9]+$
  embedding: number[]; // 512-dim FaceNet VGGFace2 metric vector
  crop_path: string;
  box: [number, number, number, number]; // [x1, y1, x2, y2]
}

export interface VoiceDoc {
  _id: string; // ^V[0-9]+$
  person_id?: string | null; // ^P[0-9]+$
  centroid: number[]; // ECAPA speaker embedding centroid vector
}

export interface UtteranceDoc {
  _id: string;
  voice_id: string; // ^V[0-9]+$
  evidence_id: string; // ^E[0-9]+$
  start: number;
  end: number;
  text: string;
}

export interface PersonDoc {
  _id: string; // ^P[0-9]+$
  name: string;
  aliases?: string[];
  aliases_norm?: string[];
  phones?: string[];
  role: PersonRole;
  status: PersonStatus;
}

export interface IdentifierDoc {
  _id: string; // type:value (e.g., "email:karan@demo.com")
  type: IdentifierType;
  person_id?: string | null; // ^P[0-9]+$
}

export interface PhoneDoc {
  _id: string; // E.164 normalized phone string
  person_id: string; // ^P[0-9]+$
}

export interface CallDoc {
  _id: string;
  evidence_id: string; // ^E[0-9]+$
  a: string;
  b: string;
  time: string;
  duration: number;
  cell?: string;
}

export interface MessageDoc {
  _id: string;
  evidence_id: string; // ^E[0-9]+$
  channel: MessageChannel;
  sender: string;
  recipients: string[];
  time: string;
  body: string;
}

export interface AccountDoc {
  _id: string; // account:number
  type: AccountType;
  holder_name: string;
  person_id?: string | null; // ^P[0-9]+$
}

export interface TransactionDoc {
  _id: string;
  evidence_id: string; // ^E[0-9]+$
  src: string;
  dst: string;
  amount: number;
  time: string;
  ref?: string;
}

export interface GraphNodeDoc {
  _id: string; // e.g., P1, account:987654321, vehicle:DL1C1234
  type: string;
  label: string;
  degree: number;
  note?: string;
}

export interface GraphEdgeDoc {
  _id: string; // src|relation|dst
  src: string;
  dst: string;
  type: string;
  evidence: string[]; // ^E[0-9]+$
  verdict: EdgeVerdict;
}

/** Complete 14-collection database snapshot for inv_{investigator_id}_{case_id} */
export interface CaseCollections {
  case: CaseContextDoc;
  evidence: EvidenceDoc[];
  faces: FaceDoc[];
  voices: VoiceDoc[];
  utterances: UtteranceDoc[];
  persons: PersonDoc[];
  identifiers: IdentifierDoc[];
  phones: PhoneDoc[];
  calls: CallDoc[];
  messages: MessageDoc[];
  accounts: AccountDoc[];
  transactions: TransactionDoc[];
  nodes: GraphNodeDoc[];
  edges: GraphEdgeDoc[];
}
