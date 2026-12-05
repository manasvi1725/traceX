import React, { createContext, useContext, useState } from 'react';
import {
  INITIAL_ACTIVITY,
  INITIAL_CASES,
  INITIAL_CORRELATIONS,
  INITIAL_EVIDENCE,
  INITIAL_GRAPH_EDGES,
  INITIAL_GRAPH_NODES,
  INITIAL_INSIGHTS,
  INITIAL_SUSPECTS,
} from '@/data/mockData';
import {
  ActivityEvent,
  CorrelationItem,
  EvidenceCategory,
  EvidenceItem,
  GraphEdgePayload,
  GraphNodeKind,
  GraphNodePayload,
  InsightItem,
  InvestigationCase,
  SuspectProfile,
  UserRole,
} from '@/types/tracex';
import { formatBytes } from '@/lib/utils';

interface UploadInput {
  file: File;
  description: string;
  caseId: string;
  uploadedBy: string;
  uploadedByRole: UserRole;
}

interface DataContextValue {
  cases: InvestigationCase[];
  evidence: EvidenceItem[];
  suspects: SuspectProfile[];
  graphNodes: GraphNodePayload[];
  graphEdges: GraphEdgePayload[];
  correlations: CorrelationItem[];
  insights: InsightItem[];
  activities: ActivityEvent[];
  activeCaseId: string;
  setActiveCaseId: (id: string) => void;
  createInvestigation: (input: {
    name: string;
    location: string;
    summary: string;
    leadInvestigator: string;
  }) => InvestigationCase;
  uploadAndProcessEvidence: (inputs: UploadInput[]) => Promise<EvidenceItem[]>;
  verifySuspectIdentity: (
    suspectId: string,
    action: 'confirm' | 'reject' | 'label',
    payload?: { name?: string; notes?: string }
  ) => void;
  updateCorrelationStatus: (id: string, status: 'confirmed' | 'rejected') => void;
  updateInsightStatus: (id: string, status: 'verified' | 'dismissed') => void;
  updateNodePosition: (id: string, position: { x: number; y: number }) => void;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

export function detectEvidenceCategory(fileName: string): {
  category: EvidenceCategory;
  ext: string;
  artworkKey: EvidenceItem['artworkKey'];
} {
  const ext = fileName.split('.').pop()?.toUpperCase() || 'TXT';
  if (['MP3', 'WAV', 'OGG', 'M4A'].includes(ext)) {
    return { category: 'audio', ext, artworkKey: 'audio' };
  }
  if (['JPG', 'JPEG', 'PNG', 'WEBP'].includes(ext)) {
    return { category: 'image', ext, artworkKey: 'suspect' };
  }
  if (['MP4', 'MOV', 'AVI', 'WEBM'].includes(ext)) {
    return { category: 'video', ext, artworkKey: 'cctv' };
  }
  if (ext === 'CSV') {
    return { category: 'call_log', ext, artworkKey: 'call_log' };
  }
  if (ext === 'JSON' && fileName.toLowerCase().includes('chat')) {
    return { category: 'chat', ext, artworkKey: 'chat' };
  }
  if (ext === 'TXT' && (fileName.toLowerCase().includes('chat') || fileName.toLowerCase().includes('msg'))) {
    return { category: 'chat', ext, artworkKey: 'chat' };
  }
  return { category: 'document', ext, artworkKey: 'folder' };
}

function categoryToNodeKind(cat: EvidenceCategory): GraphNodeKind {
  switch (cat) {
    case 'audio':
      return 'audio';
    case 'image':
      return 'image';
    case 'video':
      return 'video';
    case 'call_log':
      return 'call';
    case 'chat':
      return 'message';
    case 'document':
    default:
      return 'document';
  }
}

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cases, setCases] = useState<InvestigationCase[]>(INITIAL_CASES);
  const [evidence, setEvidence] = useState<EvidenceItem[]>(INITIAL_EVIDENCE);
  const [suspects, setSuspects] = useState<SuspectProfile[]>(INITIAL_SUSPECTS);
  const [graphNodes, setGraphNodes] = useState<GraphNodePayload[]>(INITIAL_GRAPH_NODES);
  const [graphEdges, setGraphEdges] = useState<GraphEdgePayload[]>(INITIAL_GRAPH_EDGES);
  const [correlations, setCorrelations] = useState<CorrelationItem[]>(INITIAL_CORRELATIONS);
  const [insights, setInsights] = useState<InsightItem[]>(INITIAL_INSIGHTS);
  const [activities, setActivities] = useState<ActivityEvent[]>(INITIAL_ACTIVITY);
  const [activeCaseId, setActiveCaseId] = useState<string>('case-001');

  const createInvestigation: DataContextValue['createInvestigation'] = ({
    name,
    location,
    summary,
    leadInvestigator,
  }) => {
    const nextNum = cases.length + 1;
    const code = `CASE #TRX-${String(nextNum).padStart(3, '0')}`;
    const newCase: InvestigationCase = {
      id: `case-${Date.now()}`,
      caseCode: code,
      name: name.trim(),
      createdDate: new Date().toISOString().slice(0, 10),
      status: 'Active',
      leadInvestigator,
      summary: summary.trim() || 'Newly opened digital forensics case file.',
      location: location.trim() || 'Unspecified Jurisdiction',
      evidenceIds: [],
      suspectIds: [],
    };
    setCases((prev) => [newCase, ...prev]);
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        caseId: newCase.id,
        actor: leadInvestigator,
        action: 'opened new investigation',
        target: `${code}: ${newCase.name}`,
        timestamp: 'Just now',
        kind: 'case',
      },
      ...prev,
    ]);
    return newCase;
  };

  const uploadAndProcessEvidence: DataContextValue['uploadAndProcessEvidence'] = async (inputs) => {
    // Simulated frontend-only ingestion pipeline (no backend AI claims made)
    await new Promise((r) => setTimeout(r, 700));

    const createdItems: EvidenceItem[] = [];
    const newNodes: GraphNodePayload[] = [];
    const newEdges: GraphEdgePayload[] = [];
    const newCorrelations: CorrelationItem[] = [];

    inputs.forEach((inp, idx) => {
      const detected = detectEvidenceCategory(inp.file.name);
      const evId = `EV-${Math.floor(400 + Math.random() * 599)}-${idx}`;
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);

      // Check if description mentions existing verified entities so we link without duplicating
      const descLower = inp.description.toLowerCase();
      const mentionsPier4 = descLower.includes('pier 4') || descLower.includes('harbor');
      const mentionsPhone = descLower.includes('0194') || detected.category === 'call_log' || detected.category === 'chat';

      const extractedEntities: EvidenceItem['extractedEntities'] = [
        {
          id: `ent-${Date.now()}-${idx}-1`,
          type: 'timestamp',
          value: nowStr,
          confidence: 0.99,
          verified: false,
        },
      ];

      if (mentionsPier4) {
        extractedEntities.push({
          id: `ent-${Date.now()}-${idx}-2`,
          type: 'location',
          value: 'Pier 4 Warehouse',
          confidence: 0.85,
          verified: false,
        });
      }
      if (mentionsPhone) {
        extractedEntities.push({
          id: `ent-${Date.now()}-${idx}-3`,
          type: 'phone',
          value: '+1-555-0194',
          confidence: 0.82,
          verified: false,
        });
      }

      const item: EvidenceItem = {
        id: evId,
        caseId: inp.caseId,
        uploadedBy: inp.uploadedBy,
        uploadedByRole: inp.uploadedByRole,
        fileName: inp.file.name,
        fileExtension: detected.ext,
        fileSize: formatBytes(inp.file.size || 245760),
        category: detected.category,
        source: inp.uploadedByRole === 'investigator' ? 'Investigator Direct Upload' : 'User Portal Submission',
        uploadDate: nowStr,
        status: 'unverified',
        description:
          inp.description.trim() ||
          `Uploaded ${detected.ext} file queued for forensic review (prototype simulated extraction).`,
        artworkKey: detected.artworkKey,
        extractedEntities,
        audioAnalysis:
          detected.category === 'audio'
            ? {
                duration: '00:34',
                sampleRate: '44.1 kHz',
                transcript: [
                  {
                    time: '00:06',
                    speaker: 'Speaker 1 (Unverified)',
                    text: 'Simulated transcript preview — connect backend ASR worker for live speech-to-text.',
                    flagged: true,
                  },
                ],
              }
            : undefined,
        imageAnalysis:
          detected.category === 'image'
            ? {
                resolution: '1920 × 1080 (Metadata Pending)',
                cameraMeta: 'Prototype Client Upload',
                detectedObjects: [{ label: 'Uploaded Visual Frame', confidence: 0.88, region: 'Full Frame' }],
                extractedText: ['PENDING BACKEND OCR'],
                faceDetected: false,
              }
            : undefined,
        videoAnalysis:
          detected.category === 'video'
            ? {
                duration: '01:05',
                fps: 30,
                frames: [
                  {
                    timestamp: '00:12',
                    caption: 'Key frame indexed locally; connect video worker for object tracking.',
                    objects: ['Frame-01'],
                  },
                ],
              }
            : undefined,
        chatAnalysis:
          detected.category === 'chat'
            ? {
                platform: 'Imported Chat File',
                participants: ['Participant A', 'Participant B'],
                keywords: ['Pier 4', 'Review'],
                messages: [
                  {
                    id: `msg-${Date.now()}`,
                    sender: 'Imported Entry',
                    time: '00:00',
                    text: inp.description || 'Chat export staged for entity correlation.',
                  },
                ],
              }
            : undefined,
        callLogAnalysis:
          detected.category === 'call_log'
            ? {
                totalCalls: 1,
                records: [
                  {
                    id: `rec-${Date.now()}`,
                    caller: '+1-555-0194',
                    receiver: '+1-555-0882',
                    durationSec: 58,
                    timestamp: nowStr,
                    tower: 'Pending Cell Lookup',
                    flagged: true,
                  },
                ],
                frequencySummary: [{ label: '0194 ↔ 0882', count: 1 }],
              }
            : undefined,
        documentAnalysis:
          detected.category === 'document'
            ? {
                pageCount: 1,
                excerpt:
                  inp.description ||
                  'Document indexed in local prototype store. Connect backend OCR/NLP pipeline for full extraction.',
                highlights: ['Prototype Local Index'],
              }
            : undefined,
      };

      createdItems.push(item);

      // Dynamically add evidence node to Knowledge Graph without duplicating existing verified entities
      const evNodeId = `n-ev-${evId}`;
      newNodes.push({
        id: evNodeId,
        kind: categoryToNodeKind(detected.category),
        label: inp.file.name,
        subtitle: `${evId} • Unverified`,
        verified: false,
        caseId: inp.caseId,
        linkedId: evId,
        position: { x: 240 + idx * 180, y: 660 },
        details: `Newly uploaded ${detected.ext} evidence. Links remain unverified until reviewed.`,
      });

      // Reuse existing verified node 'n-loc-1' (Pier 4 Warehouse) or 'n-phone-1' (+1-555-0194) if matched
      if (mentionsPier4 && graphNodes.some((n) => n.id === 'n-loc-1')) {
        newEdges.push({
          id: `e-dyn-${evId}-loc`,
          source: evNodeId,
          target: 'n-loc-1',
          label: 'Mentions Location (Unverified)',
          verified: false,
          supportingEvidenceId: evId,
          confidence: 0.76,
          notes: 'Matched existing verified entity Pier 4 Warehouse without creating duplicate node.',
        });
      }
      if (mentionsPhone && graphNodes.some((n) => n.id === 'n-phone-1')) {
        newEdges.push({
          id: `e-dyn-${evId}-ph`,
          source: evNodeId,
          target: 'n-phone-1',
          label: 'References Number (Unverified)',
          verified: false,
          supportingEvidenceId: evId,
          confidence: 0.74,
          notes: 'Potential link to existing node +1-555-0194.',
        });
        newCorrelations.push({
          id: `COR-${Date.now()}-${idx}`,
          caseId: inp.caseId,
          title: `Potential Link: ${inp.file.name} ↔ +1-555-0194`,
          category: 'Shared Phone Number',
          entities: ['+1-555-0194', inp.file.name],
          supportingEvidenceIds: [evId, 'EV-104'],
          timestamps: [nowStr],
          confidence: 74,
          origin: 'AI Suggested',
          status: 'unverified',
          summary: `Newly uploaded file ${inp.file.name} matched existing phone node +1-555-0194. Marked unverified pending investigator sign-off.`,
          graphNodeIds: [evNodeId, 'n-phone-1'],
        });
      }
    });

    setEvidence((prev) => [...createdItems, ...prev]);
    setCases((prev) =>
      prev.map((c) => {
        const matching = createdItems.filter((item) => item.caseId === c.id).map((item) => item.id);
        return matching.length > 0 ? { ...c, evidenceIds: [...matching, ...c.evidenceIds] } : c;
      })
    );
    setGraphNodes((prev) => [...prev, ...newNodes]);
    setGraphEdges((prev) => [...prev, ...newEdges]);
    if (newCorrelations.length > 0) {
      setCorrelations((prev) => [...newCorrelations, ...prev]);
    }
    setActivities((prev) => [
      ...createdItems.map((item) => ({
        id: `act-${item.id}`,
        caseId: item.caseId,
        actor: item.uploadedBy,
        action: 'uploaded & indexed',
        target: item.fileName,
        timestamp: 'Just now',
        kind: 'upload' as const,
      })),
      ...prev,
    ]);

    return createdItems;
  };

  const verifySuspectIdentity: DataContextValue['verifySuspectIdentity'] = (suspectId, action, payload) => {
    setSuspects((prev) =>
      prev.map((s) => {
        if (s.id !== suspectId) return s;
        if (action === 'confirm' || action === 'label') {
          const updatedName = payload?.name?.trim() || s.proposedName || s.label;
          return {
            ...s,
            label: updatedName,
            realName: updatedName,
            identityStatus: 'verified',
            notes: payload?.notes ? `${s.notes}\n[Investigator Note]: ${payload.notes}` : s.notes,
          };
        }
        return {
          ...s,
          identityStatus: 'unidentified',
          proposedName: undefined,
          notes: payload?.notes
            ? `${s.notes}\n[Association Rejected]: ${payload.notes}`
            : `${s.notes}\n[Association Rejected by Investigator]`,
        };
      })
    );

    if (action === 'confirm' || action === 'label') {
      const updatedName = payload?.name?.trim();
      setGraphNodes((prev) =>
        prev.map((n) =>
          n.linkedId === suspectId
            ? {
                ...n,
                label: updatedName || n.label,
                subtitle: 'Investigator Verified',
                verified: true,
              }
            : n
        )
      );
    }

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        caseId: 'case-001',
        actor: 'Investigator',
        action: action === 'reject' ? 'rejected proposed ID for' : 'verified identity label for',
        target: payload?.name || suspectId,
        timestamp: 'Just now',
        kind: 'verification',
      },
      ...prev,
    ]);
  };

  const updateCorrelationStatus: DataContextValue['updateCorrelationStatus'] = (id, status) => {
    setCorrelations((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              status,
              origin: status === 'confirmed' ? 'Investigator Confirmed' : c.origin,
            }
          : c
      )
    );
  };

  const updateInsightStatus: DataContextValue['updateInsightStatus'] = (id, status) => {
    setInsights((prev) => prev.map((ins) => (ins.id === id ? { ...ins, status } : ins)));
  };

  const updateNodePosition: DataContextValue['updateNodePosition'] = (id, position) => {
    setGraphNodes((prev) => prev.map((n) => (n.id === id ? { ...n, position } : n)));
  };

  return (
    <DataContext.Provider
      value={{
        cases,
        evidence,
        suspects,
        graphNodes,
        graphEdges,
        correlations,
        insights,
        activities,
        activeCaseId,
        setActiveCaseId,
        createInvestigation,
        uploadAndProcessEvidence,
        verifySuspectIdentity,
        updateCorrelationStatus,
        updateInsightStatus,
        updateNodePosition,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
