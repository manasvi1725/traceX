import {
  CaseCollections,
  CaseContextDoc,
  CaseType,
  EdgeVerdict,
  EvidenceDoc,
  EvidenceKind,
  PersonDoc,
} from '@/types/schema';

const API_URL_STORAGE_KEY = 'tracex_backend_api_url_v1';
const API_MODE_STORAGE_KEY = 'tracex_backend_api_enabled_v1';

type AccessTokenProvider = () => Promise<string | null>;

export function getDefaultApiBaseUrl(): string {
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  try {
    const stored = localStorage.getItem(API_URL_STORAGE_KEY);
    if (stored) return stored.trim().replace(/\/+$/, '');
  } catch {
    // Ignore storage access errors
  }
  return 'http://localhost:8000';
}

export function getApiEnabled(): boolean {
  try {
    const raw = localStorage.getItem(API_MODE_STORAGE_KEY);
    if (raw !== null) return raw === 'true';
  } catch {
    // Ignore storage access errors
  }
  return Boolean(import.meta.env.VITE_API_BASE_URL);
}

export function saveApiConfig(baseUrl: string, enabled: boolean): void {
  try {
    localStorage.setItem(API_URL_STORAGE_KEY, baseUrl.trim().replace(/\/+$/, ''));
    localStorage.setItem(API_MODE_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage access errors
  }
}

export interface BackendCaseSummary {
  db_name: string; // inv_{investigator_id}_{case_id}
  investigator_id: string;
  case_id: string;
  title: string;
  case: CaseContextDoc;
  evidence_count?: number;
  person_count?: number;
}

class TraceXApiClient {
  private accessTokenProvider: AccessTokenProvider | null = null;

  private get baseUrl(): string {
    return getDefaultApiBaseUrl();
  }

  setAccessTokenProvider(provider: AccessTokenProvider | null): void {
    this.accessTokenProvider = provider;
  }

  private async request<T>(
    path: string,
    init?: RequestInit,
    requiresAuthentication = true
  ): Promise<T> {
    const token = requiresAuthentication ? await this.accessTokenProvider?.() : null;
    if (requiresAuthentication && !token) {
      throw new Error('A valid Clerk session is required for this request.');
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(init?.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`API ${res.status} ${res.statusText}: ${errorText || path}`);
    }
    return (await res.json()) as T;
  }

  async healthCheck(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    const start = performance.now();
    try {
      await this.request<unknown>('/health', undefined, false);
      return {
        ok: true,
        latencyMs: Math.round(performance.now() - start),
        message: `Connected to ${this.baseUrl}`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        message: err instanceof Error ? err.message : 'Unable to reach backend server',
      };
    }
  }

  async listCases(investigatorId: string): Promise<BackendCaseSummary[]> {
    return this.request<BackendCaseSummary[]>(
      `/api/investigators/${encodeURIComponent(investigatorId)}/cases`
    );
  }

  async createCase(
    investigatorId: string,
    payload: {
      title: string;
      case_type: CaseType;
      incident_start: string;
      incident_end: string;
      amount_threshold?: number;
      case_summary?: string;
    }
  ): Promise<BackendCaseSummary> {
    return this.request<BackendCaseSummary>(
      `/api/investigators/${encodeURIComponent(investigatorId)}/cases`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async fetchCaseCollections(dbName: string): Promise<CaseCollections> {
    return this.request<CaseCollections>(`/api/cases/${encodeURIComponent(dbName)}/collections`);
  }

  async updateCaseContext(dbName: string, patch: Partial<CaseContextDoc>): Promise<CaseContextDoc> {
    return this.request<CaseContextDoc>(`/api/cases/${encodeURIComponent(dbName)}/context`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async uploadEvidence(
    dbName: string,
    file: File,
    kind: EvidenceKind,
    sha256: string,
    notes?: string
  ): Promise<EvidenceDoc> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('kind', kind);
    formData.append('sha256', sha256);
    if (notes) formData.append('notes', notes);
    return this.request<EvidenceDoc>(`/api/cases/${encodeURIComponent(dbName)}/evidence`, {
      method: 'POST',
      body: formData,
    });
  }

  async assignFacePerson(
    dbName: string,
    faceId: string,
    payload: { person_id: string | null; status?: PersonDoc['status']; name?: string }
  ): Promise<void> {
    await this.request(`/api/cases/${encodeURIComponent(dbName)}/faces/${encodeURIComponent(faceId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async assignVoicePerson(
    dbName: string,
    voiceId: string,
    payload: { person_id: string | null; status?: PersonDoc['status']; name?: string }
  ): Promise<void> {
    await this.request(`/api/cases/${encodeURIComponent(dbName)}/voices/${encodeURIComponent(voiceId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async upsertPerson(dbName: string, person: PersonDoc): Promise<PersonDoc> {
    return this.request<PersonDoc>(
      `/api/cases/${encodeURIComponent(dbName)}/persons/${encodeURIComponent(person._id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(person),
      }
    );
  }

  async updateEdgeVerdict(dbName: string, edgeId: string, verdict: EdgeVerdict): Promise<void> {
    await this.request(`/api/cases/${encodeURIComponent(dbName)}/edges/${encodeURIComponent(edgeId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ verdict }),
    });
  }

  async updateNodeNote(dbName: string, nodeId: string, note: string): Promise<void> {
    await this.request(`/api/cases/${encodeURIComponent(dbName)}/nodes/${encodeURIComponent(nodeId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ note }),
    });
  }
}

export const apiClient = new TraceXApiClient();
