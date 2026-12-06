import {
  AccountDoc,
  CallDoc,
  EvidenceKind,
  GraphEdgeDoc,
  GraphNodeDoc,
  MessageDoc,
  TransactionDoc,
} from '@/types/schema';

/**
 * Compute real SHA-256 hex digest in the browser using WebCrypto API.
 * Falls back to a deterministic 64-hex hash if crypto.subtle is unavailable.
 */
export async function computeFileSha256(file: File): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
    const bytes = Array.from(new Uint8Array(hashBuffer));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic 64-hex fallback for non-secure test contexts
  const seed = `${file.name}:${file.size}:${file.lastModified}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part = `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  return part.repeat(4).slice(0, 64);
}

/** Normalize person aliases for fuzzy matching (lowercase, alphanumeric tokens). */
export function normalizeAlias(alias: string): string {
  return alias
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalize phone numbers toward E.164 format where possible. */
export function normalizePhoneE164(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  return digits ? `+${digits}` : trimmed;
}

/** Detect schema EvidenceKind from filename and optional hint. */
export function detectSchemaEvidenceKind(fileName: string): {
  kind: EvidenceKind;
  ext: string;
} {
  const ext = fileName.split('.').pop()?.toUpperCase() || 'TXT';
  const lower = fileName.toLowerCase();

  if (['MP3', 'WAV', 'OGG', 'M4A', 'AAC', 'FLAC'].includes(ext)) {
    return { kind: 'audio', ext };
  }
  if (['JPG', 'JPEG', 'PNG', 'WEBP', 'BMP'].includes(ext)) {
    return { kind: 'image', ext };
  }
  if (['MP4', 'MOV', 'AVI', 'WEBM', 'MKV'].includes(ext)) {
    return { kind: 'video', ext };
  }
  if (
    lower.includes('txn') ||
    lower.includes('trans') ||
    lower.includes('bank') ||
    lower.includes('upi') ||
    lower.includes('ledger')
  ) {
    return { kind: 'transactions', ext };
  }
  if (lower.includes('call') || lower.includes('cdr') || ext === 'CSV') {
    return { kind: 'calllog', ext };
  }
  return { kind: 'chat', ext };
}

/** Recompute node.degree dynamically from active GraphEdgeDoc list. */
export function recomputeNodeDegrees(
  nodes: GraphNodeDoc[],
  edges: GraphEdgeDoc[]
): GraphNodeDoc[] {
  const counts = new Map<string, number>();
  edges.forEach((e) => {
    counts.set(e.src, (counts.get(e.src) || 0) + 1);
    counts.set(e.dst, (counts.get(e.dst) || 0) + 1);
  });
  return nodes.map((n) => ({
    ...n,
    degree: counts.get(n._id) || 0,
  }));
}

/** Create deterministic 512-dim normalized mock embedding for prototype FaceNet vectors. */
export function makeStubVector(dim: number, seed: number): number[] {
  const vec: number[] = [];
  for (let i = 0; i < dim; i++) {
    const val = Math.sin((i + 1) * (seed + 1) * 0.37) * 0.25;
    vec.push(Number(val.toFixed(5)));
  }
  return vec;
}

/** Parse CSV/JSON text client-side into Calls, Messages, or Transactions when available. */
export async function parseStructuredEvidencePreview(
  file: File,
  evidenceId: string,
  kind: EvidenceKind
): Promise<{
  calls: CallDoc[];
  messages: MessageDoc[];
  transactions: TransactionDoc[];
  accounts: AccountDoc[];
}> {
  const empty = { calls: [], messages: [], transactions: [], accounts: [] };
  if (!['transactions', 'calllog', 'chat'].includes(kind)) return empty;

  try {
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return empty;

    if (kind === 'transactions') {
      const txns: TransactionDoc[] = [];
      const accMap = new Map<string, AccountDoc>();
      const startIdx = lines[0].toLowerCase().includes('src') || lines[0].toLowerCase().includes('amount') ? 1 : 0;
      lines.slice(startIdx, startIdx + 25).forEach((line, idx) => {
        const cols = line.split(',').map((c) => c.trim());
        if (cols.length >= 3) {
          const srcRaw = cols[0].startsWith('account:') ? cols[0] : `account:${cols[0]}`;
          const dstRaw = cols[1].startsWith('account:') ? cols[1] : `account:${cols[1]}`;
          const amount = Number(cols[2]) || 0;
          const time = cols[3] || new Date().toISOString();
          const ref = cols[4] || `REF-${evidenceId}-${idx + 1}`;
          txns.push({
            _id: `TXN-${evidenceId}-${idx + 1}`,
            evidence_id: evidenceId,
            src: srcRaw,
            dst: dstRaw,
            amount,
            time,
            ref,
          });
          if (!accMap.has(srcRaw)) {
            accMap.set(srcRaw, {
              _id: srcRaw,
              type: srcRaw.includes('@') ? 'upi' : 'bank',
              holder_name: `Holder (${srcRaw.replace('account:', '')})`,
              person_id: null,
            });
          }
          if (!accMap.has(dstRaw)) {
            accMap.set(dstRaw, {
              _id: dstRaw,
              type: dstRaw.includes('@') ? 'upi' : 'bank',
              holder_name: `Holder (${dstRaw.replace('account:', '')})`,
              person_id: null,
            });
          }
        }
      });
      return { calls: [], messages: [], transactions: txns, accounts: Array.from(accMap.values()) };
    }

    if (kind === 'calllog') {
      const calls: CallDoc[] = [];
      const startIdx = lines[0].toLowerCase().includes('caller') || lines[0].toLowerCase().includes('a,') ? 1 : 0;
      lines.slice(startIdx, startIdx + 25).forEach((line, idx) => {
        const cols = line.split(',').map((c) => c.trim());
        if (cols.length >= 2) {
          calls.push({
            _id: `CALL-${evidenceId}-${idx + 1}`,
            evidence_id: evidenceId,
            a: normalizePhoneE164(cols[0]),
            b: normalizePhoneE164(cols[1]),
            time: cols[2] || new Date().toISOString(),
            duration: Number(cols[3]) || 45,
            cell: cols[4] || 'Cell-Tower-Pending',
          });
        }
      });
      return { calls, messages: [], transactions: [], accounts: [] };
    }

    if (kind === 'chat') {
      const isEmail = file.name.toLowerCase().includes('email') || text.toLowerCase().includes('subject:');
      const msgs: MessageDoc[] = lines.slice(0, 20).map((line, idx) => ({
        _id: `MSG-${evidenceId}-${idx + 1}`,
        evidence_id: evidenceId,
        channel: isEmail ? 'email' : 'chat',
        sender: isEmail ? 'email:unknown@parsed.local' : '+15550194',
        recipients: [isEmail ? 'email:recipient@parsed.local' : '+15550882'],
        time: new Date().toISOString(),
        body: line,
      }));
      return { calls: [], messages: msgs, transactions: [], accounts: [] };
    }
  } catch {
    return empty;
  }

  return empty;
}
