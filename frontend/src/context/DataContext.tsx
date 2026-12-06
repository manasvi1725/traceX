import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_CORRELATIONS, INITIAL_INSIGHTS } from '@/data/mockData';
import { INITIAL_ACTIVITY, INITIAL_CASE_DATABASES } from '@/data/mockDatabase';
import {
  apiClient,
  getApiEnabled,
  getDefaultApiBaseUrl,
  saveApiConfig,
} from '@/lib/apiClient';
import {
  computeFileSha256,
  detectSchemaEvidenceKind,
  normalizeAlias,
  normalizePhoneE164,
  parseStructuredEvidencePreview,
  recomputeNodeDegrees,
} from '@/lib/forensics';
import { formatBytes } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import {
  AccountDoc,
  ActivityEvent,
  CaseContextDoc,
  CaseRecord,
  CaseType,
  CorrelationItem,
  EdgeVerdict,
  EvidenceDoc,
  EvidenceKind,
  EvidenceUiMeta,
  GraphEdgeDoc,
  GraphNodeDoc,
  IdentifierDoc,
  InsightItem,
  PersonDoc,
  PersonRole,
  PersonStatus,
  PhoneDoc,
  UserRole,
} from '@/types/tracex';

export interface UploadEvidenceInput {
  file: File;
  kindOverride?: EvidenceKind;
  description: string;
  caseId: string;
  uploadedBy: string;
  uploadedByRole: UserRole;
}

export interface UploadEvidenceResult {
  evidence: EvidenceDoc;
  duplicateOf?: string;
}

interface DataContextValue {
  caseRecords: CaseRecord[];
  activeCaseId: string;
  activeCase: CaseRecord;
  setActiveCaseId: (id: string) => void;
  activities: ActivityEvent[];

  // Backend API configuration & live sync
  apiBaseUrl: string;
  apiEnabled: boolean;
  apiStatus: 'offline_local' | 'syncing' | 'connected' | 'error';
  apiError: string | null;
  configureBackendApi: (
    baseUrl: string,
    enabled: boolean
  ) => Promise<{ ok: boolean; latencyMs: number; message: string } | null>;
  refreshCaseFromBackend: (caseId?: string) => Promise<void>;

  // Case Context CRUD
  createCase: (input: {
    name: string;
    location: string;
    case_type: CaseType;
    incident_start: string;
    incident_end: string;
    amount_threshold?: number;
    case_summary?: string;
    leadInvestigator: string;
    investigatorId?: string;
  }) => Promise<CaseRecord>;
  updateCaseContext: (caseId: string, patch: Partial<CaseContextDoc>) => Promise<void>;

  // Evidence ingestion (SHA-256 + stage pipeline + structured parsing)
  uploadEvidenceFiles: (inputs: UploadEvidenceInput[]) => Promise<UploadEvidenceResult[]>;

  // Persons, Biometrics (Faces / Voices), Identifiers, Phones, Accounts
  assignFaceToPerson: (
    caseId: string,
    faceId: string,
    payload: {
      personId: string | null;
      newName?: string;
      role?: PersonRole;
      status?: PersonStatus;
    }
  ) => Promise<void>;
  assignVoiceToPerson: (
    caseId: string,
    voiceId: string,
    payload: {
      personId: string | null;
      newName?: string;
      role?: PersonRole;
      status?: PersonStatus;
    }
  ) => Promise<void>;
  upsertPerson: (caseId: string, person: PersonDoc) => Promise<void>;
  linkIdentifierToPerson: (
    caseId: string,
    identifier: IdentifierDoc
  ) => void;
  linkPhoneToPerson: (caseId: string, phone: string, personId: string) => void;
  linkAccountToPerson: (caseId: string, account: AccountDoc) => void;

  // Knowledge Graph
  updateEdgeVerdict: (caseId: string, edgeId: string, verdict: EdgeVerdict) => Promise<void>;
  updateNodeNote: (caseId: string, nodeId: string, note: string) => Promise<void>;
  updateNodePosition: (caseId: string, nodeId: string, position: { x: number; y: number }) => void;

  // Preserved Correlation Engine & Insights (unchanged pages)
  correlations: CorrelationItem[];
  insights: InsightItem[];
  updateCorrelationStatus: (id: string, status: 'confirmed' | 'rejected') => void;
  updateInsightStatus: (id: string, status: 'verified' | 'dismissed') => void;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

function nextId(prefix: string, existingIds: string[]): string {
  const nums = existingIds
    .map((id) => {
      const m = id.match(new RegExp(`^${prefix}(\\d+)$`));
      return m ? Number(m[1]) : 0;
    })
    .filter((n) => !Number.isNaN(n));
  const max = nums.length > 0 ? Math.max(...nums) : 0;
  return `${prefix}${max + 1}`;
}

function artworkForKind(kind: EvidenceKind): EvidenceUiMeta['artworkKey'] {
  switch (kind) {
    case 'image':
      return 'suspect';
    case 'video':
      return 'cctv';
    case 'audio':
      return 'audio';
    case 'calllog':
      return 'call_log';
    case 'chat':
      return 'chat';
    case 'transactions':
    default:
      return 'folder';
  }
}

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { getToken, isLoaded: authLoaded, user } = useAuth();
  const [caseRecords, setCaseRecords] = useState<CaseRecord[]>(INITIAL_CASE_DATABASES);
  const [activeCaseId, setActiveCaseId] = useState<string>(INITIAL_CASE_DATABASES[0].id);
  const [activities, setActivities] = useState<ActivityEvent[]>(INITIAL_ACTIVITY);

  const [apiBaseUrl, setApiBaseUrl] = useState<string>(() => getDefaultApiBaseUrl());
  const [apiEnabled, setApiEnabled] = useState<boolean>(() => getApiEnabled());
  const [apiStatus, setApiStatus] = useState<DataContextValue['apiStatus']>(() =>
    getApiEnabled() ? 'syncing' : 'offline_local'
  );
  const [apiError, setApiError] = useState<string | null>(null);

  const [correlations, setCorrelations] = useState<CorrelationItem[]>(INITIAL_CORRELATIONS);
  const [insights, setInsights] = useState<InsightItem[]>(INITIAL_INSIGHTS);

  useEffect(() => {
    apiClient.setAccessTokenProvider(authLoaded && user ? getToken : null);
  }, [authLoaded, getToken, user]);

  const activeCase = useMemo(
    () => caseRecords.find((c) => c.id === activeCaseId) || caseRecords[0],
    [caseRecords, activeCaseId]
  );

  const refreshCaseFromBackend = useCallback(
    async (targetCaseId?: string) => {
      if (!apiEnabled) {
        setApiStatus('offline_local');
        setApiError(null);
        return;
      }
      const target = caseRecords.find((c) => c.id === (targetCaseId || activeCaseId)) || activeCase;
      setApiStatus('syncing');
      setApiError(null);
      try {
        const collections = await apiClient.fetchCaseCollections(target.dbName);
        setCaseRecords((prev) =>
          prev.map((c) =>
            c.id === target.id
              ? {
                  ...c,
                  collections: {
                    ...collections,
                    nodes: recomputeNodeDegrees(collections.nodes, collections.edges),
                  },
                }
              : c
          )
        );
        setApiStatus('connected');
      } catch (err) {
        setApiStatus('error');
        setApiError(err instanceof Error ? err.message : 'Backend sync failed');
      }
    },
    [apiEnabled, activeCaseId, activeCase, caseRecords, authLoaded, user]
  );

  useEffect(() => {
    if (apiEnabled && authLoaded && user) {
      void refreshCaseFromBackend(activeCaseId);
    }
  }, [activeCaseId, apiEnabled, authLoaded, refreshCaseFromBackend, user]);

  const configureBackendApi: DataContextValue['configureBackendApi'] = async (baseUrl, enabled) => {
    saveApiConfig(baseUrl, enabled);
    setApiBaseUrl(baseUrl.trim().replace(/\/+$/, ''));
    setApiEnabled(enabled);
    if (!enabled) {
      setApiStatus('offline_local');
      setApiError(null);
      return null;
    }
    setApiStatus('syncing');
    setApiError(null);
    const check = await apiClient.healthCheck();
    if (!check.ok) {
      setApiStatus('error');
      setApiError(check.message);
      return check;
    }
    setApiStatus('connected');
    await refreshCaseFromBackend(activeCaseId);
    return check;
  };

  const createCase: DataContextValue['createCase'] = async ({
    name,
    location,
    case_type,
    incident_start,
    incident_end,
    amount_threshold,
    case_summary,
    leadInvestigator,
    investigatorId = 'usr-inv-01',
  }) => {
    const nextNum = caseRecords.length + 1;
    const caseId = `case${String(nextNum).padStart(3, '0')}`;
    const dbName = `inv_${investigatorId}_${caseId}`;
    const caseCode = `CASE #TRX-${String(nextNum).padStart(3, '0')}`;

    const contextDoc: CaseContextDoc = {
      _id: 'context',
      case_type,
      incident_start: incident_start || new Date().toISOString(),
      incident_end: incident_end || new Date().toISOString(),
      amount_threshold:
        typeof amount_threshold === 'number' && !Number.isNaN(amount_threshold)
          ? amount_threshold
          : undefined,
      case_summary: case_summary?.trim() || 'Newly initialized investigation database.',
    };

    const newRecord: CaseRecord = {
      id: caseId,
      dbName,
      caseCode,
      name: name.trim(),
      createdDate: new Date().toISOString().slice(0, 10),
      status: 'Active',
      leadInvestigator,
      location: location.trim() || 'Unspecified Jurisdiction',
      collections: {
        case: contextDoc,
        evidence: [],
        faces: [],
        voices: [],
        utterances: [],
        persons: [],
        identifiers: [],
        phones: [],
        calls: [],
        messages: [],
        accounts: [],
        transactions: [],
        nodes: [],
        edges: [],
      },
      evidenceMeta: {},
      faceEvidenceMap: {},
      nodePositions: {},
    };

    if (apiEnabled) {
      try {
        const created = await apiClient.createCase(investigatorId, {
          title: newRecord.name,
          case_type,
          incident_start: contextDoc.incident_start,
          incident_end: contextDoc.incident_end,
          amount_threshold: contextDoc.amount_threshold,
          case_summary: contextDoc.case_summary,
        });
        newRecord.dbName = created.db_name;
        newRecord.id = created.case_id;
        setApiStatus('connected');
        setApiError(null);
      } catch (err) {
        setApiStatus('error');
        setApiError(err instanceof Error ? err.message : 'Failed to create case on backend');
        throw err;
      }
    }

    setCaseRecords((prev) => [newRecord, ...prev]);
    setActiveCaseId(newRecord.id);
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        caseId: newRecord.id,
        actor: leadInvestigator,
        action: 'initialized database',
        target: `${newRecord.dbName} (${case_type})`,
        timestamp: 'Just now',
        kind: 'case',
      },
      ...prev,
    ]);
    return newRecord;
  };

  const updateCaseContext: DataContextValue['updateCaseContext'] = async (caseId, patch) => {
    const target = caseRecords.find((c) => c.id === caseId);
    if (!target) return;

    if (apiEnabled) {
      try {
        await apiClient.updateCaseContext(target.dbName, patch);
        setApiStatus('connected');
        setApiError(null);
      } catch (err) {
        setApiStatus('error');
        setApiError(err instanceof Error ? err.message : 'Failed to update case context');
        throw err;
      }
    }

    setCaseRecords((prev) =>
      prev.map((c) =>
        c.id === caseId
          ? {
              ...c,
              collections: {
                ...c.collections,
                case: { ...c.collections.case, ...patch, _id: 'context' },
              },
            }
          : c
      )
    );
  };

  const uploadEvidenceFiles: DataContextValue['uploadEvidenceFiles'] = async (inputs) => {
    const results: UploadEvidenceResult[] = [];

    for (const inp of inputs) {
      const sha256 = await computeFileSha256(inp.file);
      const detected = detectSchemaEvidenceKind(inp.file.name);
      const kind: EvidenceKind = inp.kindOverride || detected.kind;

      const targetCase = caseRecords.find((c) => c.id === inp.caseId) || activeCase;
      const existingDup = targetCase.collections.evidence.find(
        (ev) => ev.sha256.toLowerCase() === sha256.toLowerCase()
      );

      const usedIds = [
        ...targetCase.collections.evidence.map((e) => e._id),
        ...results.map((r) => r.evidence._id),
      ];
      const newEvId = nextId('E', usedIds);

      let evidenceDoc: EvidenceDoc = {
        _id: newEvId,
        orig_name: inp.file.name,
        kind,
        sha256,
        stage: 'registered',
      };

      if (apiEnabled) {
        try {
          evidenceDoc = await apiClient.uploadEvidence(
            targetCase.dbName,
            inp.file,
            kind,
            sha256,
            inp.description
          );
          setApiStatus('connected');
          setApiError(null);
        } catch (err) {
          setApiStatus('error');
          setApiError(err instanceof Error ? err.message : 'Backend upload failed');
          throw err;
        }
      }

      const parsed = await parseStructuredEvidencePreview(inp.file, evidenceDoc._id, kind);
      const hasParsedRecords =
        parsed.calls.length > 0 || parsed.messages.length > 0 || parsed.transactions.length > 0;

      if (!apiEnabled && hasParsedRecords) {
        evidenceDoc = { ...evidenceDoc, stage: 'understood' };
      }

      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
      const uiMeta: EvidenceUiMeta = {
        evidenceId: evidenceDoc._id,
        caseId: targetCase.id,
        uploadedBy: inp.uploadedBy,
        uploadedByRole: inp.uploadedByRole,
        fileExtension: detected.ext,
        fileSize: formatBytes(inp.file.size || 2048),
        source: inp.uploadedByRole === 'investigator' ? 'Investigator Direct Intake' : 'User Portal Intake',
        uploadDate: nowStr,
        description:
          inp.description.trim() ||
          `Ingested ${kind} file (${evidenceDoc._id}) with SHA-256 verification.`,
        duplicateOf: existingDup?._id,
        artworkKey: artworkForKind(kind),
      };

      setCaseRecords((prev) =>
        prev.map((c) => {
          if (c.id !== targetCase.id) return c;

          const newAccounts = [...c.collections.accounts];
          parsed.accounts.forEach((acc) => {
            if (!newAccounts.some((existing) => existing._id === acc._id)) {
              newAccounts.push(acc);
            }
          });

          const newNodes: GraphNodeDoc[] = [...c.collections.nodes];
          const newEdges: GraphEdgeDoc[] = [...c.collections.edges];
          const newPositions = { ...c.nodePositions };

          parsed.transactions.forEach((txn, tIdx) => {
            if (!newNodes.some((n) => n._id === txn.src)) {
              newNodes.push({
                _id: txn.src,
                type: 'account',
                label: txn.src,
                degree: 0,
                note: `Ingested from ${evidenceDoc._id}`,
              });
              newPositions[txn.src] = { x: 120 + tIdx * 160, y: 540 };
            }
            if (!newNodes.some((n) => n._id === txn.dst)) {
              newNodes.push({
                _id: txn.dst,
                type: 'account',
                label: txn.dst,
                degree: 0,
                note: `Ingested from ${evidenceDoc._id}`,
              });
              newPositions[txn.dst] = { x: 340 + tIdx * 160, y: 540 };
            }
            const edgeId = `${txn.src}|TRANSFERRED_TO|${txn.dst}`;
            const existingEdge = newEdges.find((e) => e._id === edgeId);
            if (existingEdge) {
              if (!existingEdge.evidence.includes(evidenceDoc._id)) {
                existingEdge.evidence = [...existingEdge.evidence, evidenceDoc._id];
              }
            } else {
              newEdges.push({
                _id: edgeId,
                src: txn.src,
                dst: txn.dst,
                type: 'TRANSFERRED_TO',
                evidence: [evidenceDoc._id],
                verdict: 'weak',
              });
            }
          });

          return {
            ...c,
            collections: {
              ...c.collections,
              evidence: [evidenceDoc, ...c.collections.evidence],
              calls: [...parsed.calls, ...c.collections.calls],
              messages: [...parsed.messages, ...c.collections.messages],
              transactions: [...parsed.transactions, ...c.collections.transactions],
              accounts: newAccounts,
              nodes: recomputeNodeDegrees(newNodes, newEdges),
              edges: newEdges,
            },
            evidenceMeta: {
              ...c.evidenceMeta,
              [evidenceDoc._id]: uiMeta,
            },
            nodePositions: newPositions,
          };
        })
      );

      results.push({ evidence: evidenceDoc, duplicateOf: existingDup?._id });
    }

    setActivities((prev) => [
      ...results.map((r) => ({
        id: `act-${Date.now()}-${r.evidence._id}`,
        caseId: inputs[0]?.caseId,
        actor: inputs[0]?.uploadedBy || 'Analyst',
        action: r.duplicateOf
          ? `flagged duplicate SHA-256 (matches ${r.duplicateOf})`
          : `registered ${r.evidence.kind} evidence`,
        target: `${r.evidence._id}: ${r.evidence.orig_name}`,
        timestamp: 'Just now',
        kind: 'upload' as const,
      })),
      ...prev,
    ]);

    return results;
  };

  const assignFaceToPerson: DataContextValue['assignFaceToPerson'] = async (
    caseId,
    faceId,
    { personId, newName, role = 'suspect', status }
  ) => {
    const target = caseRecords.find((c) => c.id === caseId);
    if (!target) return;

    let resolvedPersonId = personId;
    const resolvedStatus: PersonStatus =
      status || (newName?.trim() || personId ? 'identified' : 'unknown_confirmed');

    if (apiEnabled) {
      try {
        await apiClient.assignFacePerson(target.dbName, faceId, {
          person_id: resolvedPersonId,
          status: resolvedStatus,
          name: newName,
        });
        setApiStatus('connected');
        setApiError(null);
      } catch (err) {
        setApiStatus('error');
        setApiError(err instanceof Error ? err.message : 'Failed to update face attribution');
        throw err;
      }
    }

    setCaseRecords((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        let persons = [...c.collections.persons];

        if (!resolvedPersonId && newName?.trim()) {
          resolvedPersonId = nextId(
            'P',
            persons.map((p) => p._id)
          );
          persons.push({
            _id: resolvedPersonId,
            name: newName.trim(),
            aliases: [],
            aliases_norm: [],
            phones: [],
            role,
            status: 'identified',
          });
        } else if (resolvedPersonId) {
          persons = persons.map((p) =>
            p._id === resolvedPersonId
              ? {
                  ...p,
                  name: newName?.trim() || p.name,
                  status: resolvedStatus,
                }
              : p
          );
        }

        const faces = c.collections.faces.map((f) =>
          f._id === faceId ? { ...f, person_id: resolvedPersonId } : f
        );

        const nodes = c.collections.nodes.map((n) =>
          resolvedPersonId && n._id === resolvedPersonId
            ? { ...n, label: newName?.trim() || persons.find((p) => p._id === resolvedPersonId)?.name || n.label }
            : n
        );

        return {
          ...c,
          collections: {
            ...c.collections,
            persons,
            faces,
            nodes,
          },
        };
      })
    );

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        caseId,
        actor: 'Investigator',
        action:
          resolvedStatus === 'unknown_confirmed'
            ? `confirmed ${faceId} as unknown_confirmed`
            : `linked face crop ${faceId} → ${resolvedPersonId || newName}`,
        target: faceId,
        timestamp: 'Just now',
        kind: 'verification',
      },
      ...prev,
    ]);
  };

  const assignVoiceToPerson: DataContextValue['assignVoiceToPerson'] = async (
    caseId,
    voiceId,
    { personId, newName, role = 'suspect', status }
  ) => {
    const target = caseRecords.find((c) => c.id === caseId);
    if (!target) return;

    const resolvedStatus: PersonStatus =
      status || (newName?.trim() || personId ? 'identified' : 'unknown_confirmed');

    if (apiEnabled) {
      try {
        await apiClient.assignVoicePerson(target.dbName, voiceId, {
          person_id: personId,
          status: resolvedStatus,
          name: newName,
        });
        setApiStatus('connected');
      } catch (err) {
        setApiStatus('error');
        setApiError(err instanceof Error ? err.message : 'Failed to update voice attribution');
        throw err;
      }
    }

    setCaseRecords((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        let resolvedId = personId;
        let persons = [...c.collections.persons];

        if (!resolvedId && newName?.trim()) {
          resolvedId = nextId(
            'P',
            persons.map((p) => p._id)
          );
          persons.push({
            _id: resolvedId,
            name: newName.trim(),
            aliases: [],
            aliases_norm: [],
            phones: [],
            role,
            status: 'identified',
          });
        } else if (resolvedId) {
          persons = persons.map((p) =>
            p._id === resolvedId
              ? { ...p, name: newName?.trim() || p.name, status: resolvedStatus }
              : p
          );
        }

        const voices = c.collections.voices.map((v) =>
          v._id === voiceId ? { ...v, person_id: resolvedId } : v
        );

        return {
          ...c,
          collections: {
            ...c.collections,
            persons,
            voices,
          },
        };
      })
    );
  };

  const upsertPerson: DataContextValue['upsertPerson'] = async (caseId, person) => {
    const target = caseRecords.find((c) => c.id === caseId);
    if (!target) return;

    const normalizedPerson: PersonDoc = {
      ...person,
      aliases_norm: (person.aliases || []).map(normalizeAlias).filter(Boolean),
      phones: (person.phones || []).map(normalizePhoneE164).filter(Boolean),
    };

    if (apiEnabled) {
      try {
        await apiClient.upsertPerson(target.dbName, normalizedPerson);
        setApiStatus('connected');
      } catch (err) {
        setApiStatus('error');
        setApiError(err instanceof Error ? err.message : 'Failed to save person record');
        throw err;
      }
    }

    setCaseRecords((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const exists = c.collections.persons.some((p) => p._id === normalizedPerson._id);
        const persons = exists
          ? c.collections.persons.map((p) => (p._id === normalizedPerson._id ? normalizedPerson : p))
          : [...c.collections.persons, normalizedPerson];

        // Sync phones index
        const phoneMap = new Map<string, PhoneDoc>();
        c.collections.phones.forEach((ph) => phoneMap.set(ph._id, ph));
        (normalizedPerson.phones || []).forEach((ph) => {
          phoneMap.set(ph, { _id: ph, person_id: normalizedPerson._id });
        });

        const nodes = c.collections.nodes.map((n) =>
          n._id === normalizedPerson._id ? { ...n, label: normalizedPerson.name } : n
        );

        return {
          ...c,
          collections: {
            ...c.collections,
            persons,
            phones: Array.from(phoneMap.values()),
            nodes,
          },
        };
      })
    );
  };

  const linkIdentifierToPerson: DataContextValue['linkIdentifierToPerson'] = (
    caseId,
    identifier
  ) => {
    setCaseRecords((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const exists = c.collections.identifiers.some((i) => i._id === identifier._id);
        const identifiers = exists
          ? c.collections.identifiers.map((i) => (i._id === identifier._id ? identifier : i))
          : [...c.collections.identifiers, identifier];
        return {
          ...c,
          collections: { ...c.collections, identifiers },
        };
      })
    );
  };

  const linkPhoneToPerson: DataContextValue['linkPhoneToPerson'] = (caseId, phone, personId) => {
    const e164 = normalizePhoneE164(phone);
    setCaseRecords((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const exists = c.collections.phones.some((p) => p._id === e164);
        const phones = exists
          ? c.collections.phones.map((p) => (p._id === e164 ? { _id: e164, person_id: personId } : p))
          : [...c.collections.phones, { _id: e164, person_id: personId }];
        const persons = c.collections.persons.map((p) =>
          p._id === personId
            ? { ...p, phones: Array.from(new Set([...(p.phones || []), e164])) }
            : p
        );
        return {
          ...c,
          collections: { ...c.collections, phones, persons },
        };
      })
    );
  };

  const linkAccountToPerson: DataContextValue['linkAccountToPerson'] = (caseId, account) => {
    setCaseRecords((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const exists = c.collections.accounts.some((a) => a._id === account._id);
        const accounts = exists
          ? c.collections.accounts.map((a) => (a._id === account._id ? account : a))
          : [...c.collections.accounts, account];
        return {
          ...c,
          collections: { ...c.collections, accounts },
        };
      })
    );
  };

  const updateEdgeVerdict: DataContextValue['updateEdgeVerdict'] = async (
    caseId,
    edgeId,
    verdict
  ) => {
    const target = caseRecords.find((c) => c.id === caseId);
    if (!target) return;

    if (apiEnabled) {
      try {
        await apiClient.updateEdgeVerdict(target.dbName, edgeId, verdict);
        setApiStatus('connected');
      } catch (err) {
        setApiStatus('error');
        setApiError(err instanceof Error ? err.message : 'Failed to update edge verdict');
        throw err;
      }
    }

    setCaseRecords((prev) =>
      prev.map((c) =>
        c.id === caseId
          ? {
              ...c,
              collections: {
                ...c.collections,
                edges: c.collections.edges.map((e) =>
                  e._id === edgeId ? { ...e, verdict } : e
                ),
              },
            }
          : c
      )
    );
  };

  const updateNodeNote: DataContextValue['updateNodeNote'] = async (caseId, nodeId, note) => {
    const target = caseRecords.find((c) => c.id === caseId);
    if (!target) return;

    if (apiEnabled) {
      try {
        await apiClient.updateNodeNote(target.dbName, nodeId, note);
        setApiStatus('connected');
      } catch (err) {
        setApiStatus('error');
        setApiError(err instanceof Error ? err.message : 'Failed to save node note');
        throw err;
      }
    }

    setCaseRecords((prev) =>
      prev.map((c) =>
        c.id === caseId
          ? {
              ...c,
              collections: {
                ...c.collections,
                nodes: c.collections.nodes.map((n) =>
                  n._id === nodeId ? { ...n, note } : n
                ),
              },
            }
          : c
      )
    );
  };

  const updateNodePosition: DataContextValue['updateNodePosition'] = (caseId, nodeId, position) => {
    setCaseRecords((prev) =>
      prev.map((c) =>
        c.id === caseId
          ? {
              ...c,
              nodePositions: {
                ...c.nodePositions,
                [nodeId]: position,
              },
            }
          : c
      )
    );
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

  return (
    <DataContext.Provider
      value={{
        caseRecords,
        activeCaseId,
        activeCase,
        setActiveCaseId,
        activities,
        apiBaseUrl,
        apiEnabled,
        apiStatus,
        apiError,
        configureBackendApi,
        refreshCaseFromBackend,
        createCase,
        updateCaseContext,
        uploadEvidenceFiles,
        assignFaceToPerson,
        assignVoiceToPerson,
        upsertPerson,
        linkIdentifierToPerson,
        linkPhoneToPerson,
        linkAccountToPerson,
        updateEdgeVerdict,
        updateNodeNote,
        updateNodePosition,
        correlations,
        insights,
        updateCorrelationStatus,
        updateInsightStatus,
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
