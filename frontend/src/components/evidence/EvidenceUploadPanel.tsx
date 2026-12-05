import React, { useRef, useState } from 'react';
import { Upload, CheckCircle2, FileWarning, X, ShieldAlert } from 'lucide-react';
import {
  PixelCassetteIcon,
  PixelFloppyIcon,
  PixelJpegIcon,
  PixelMovieIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
} from '@/components/retro/PixelIcons';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { UploadEvidenceResult, useData } from '@/context/DataContext';
import { useAuth } from '@/context/AuthContext';
import { detectSchemaEvidenceKind } from '@/lib/forensics';
import { EvidenceKind, SCHEMA_EVIDENCE_KINDS } from '@/types/tracex';
import { formatBytes } from '@/lib/utils';

interface EvidenceUploadPanelProps {
  onUploaded?: (results: UploadEvidenceResult[]) => void;
}

const SUPPORTED_BADGES: Array<{ kind: EvidenceKind; label: string; exts: string }> = [
  { kind: 'image', label: 'image', exts: 'JPG, PNG, WEBP' },
  { kind: 'video', label: 'video', exts: 'MP4, MOV, AVI' },
  { kind: 'transactions', label: 'transactions', exts: 'CSV, JSON' },
  { kind: 'calllog', label: 'calllog', exts: 'CSV, CDR' },
  { kind: 'chat', label: 'chat / email', exts: 'TXT, JSON, EML' },
  { kind: 'audio', label: 'audio', exts: 'MP3, WAV, OGG' },
];

interface StagedEntry {
  file: File;
  kind: EvidenceKind;
  ext: string;
}

export const EvidenceUploadPanel: React.FC<EvidenceUploadPanelProps> = ({ onUploaded }) => {
  const { user } = useAuth();
  const { caseRecords, activeCaseId, uploadEvidenceFiles, apiEnabled } = useData();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [staged, setStaged] = useState<StagedEntry[]>([]);
  const [description, setDescription] = useState('');
  const [targetCaseId, setTargetCaseId] = useState(activeCaseId);
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<UploadEvidenceResult[] | null>(null);

  const addFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setResults(null);
    const list = Array.from(files).map((file) => {
      const detected = detectSchemaEvidenceKind(file.name);
      return { file, kind: detected.kind, ext: detected.ext };
    });
    setStaged((prev) => [...prev, ...list]);
  };

  const handleSamplePack = () => {
    const csvSample = new File(
      [
        'src,dst,amount,time,ref\n1100442288,987654321,72000,2026-12-01T00:15:00Z,NEFT-SAMPLE-01\n987654321,karan@okicici,49500,2026-12-01T00:22:00Z,UPI-SAMPLE-02',
      ],
      'sample_upi_transactions.csv',
      { type: 'text/csv' }
    );
    const chatSample = new File(
      ['Confirming transfer batch to account:987654321 before cutoff.'],
      'sample_whatsapp_chat.txt',
      { type: 'text/plain' }
    );
    setStaged((prev) => [
      ...prev,
      { file: csvSample, kind: 'transactions', ext: 'CSV' },
      { file: chatSample, kind: 'chat', ext: 'TXT' },
    ]);
    if (!description) {
      setDescription('Sample financial transactions CSV & WhatsApp chat export.');
    }
    setResults(null);
    setError(null);
  };

  const updateKind = (index: number, kind: EvidenceKind) => {
    setStaged((prev) => prev.map((entry, i) => (i === index ? { ...entry, kind } : entry)));
  };

  const removeFile = (index: number) => {
    setStaged((prev) => prev.filter((_, idx) => idx !== index));
  };

  const getIconForKind = (kind: EvidenceKind) => {
    switch (kind) {
      case 'audio':
        return <PixelCassetteIcon size={24} />;
      case 'image':
        return <PixelJpegIcon size={24} />;
      case 'video':
        return <PixelMovieIcon size={24} />;
      case 'calllog':
      case 'chat':
        return <PixelPhoneIcon size={24} />;
      case 'transactions':
      default:
        return <PixelNotepadIcon size={24} />;
    }
  };

  const handleProcess = async () => {
    setError(null);
    if (staged.length === 0) {
      setError('Select or drop at least one evidence file before processing.');
      return;
    }
    setProgress(20);
    const timer = window.setInterval(() => {
      setProgress((prev) => (prev !== null && prev < 85 ? prev + 15 : prev));
    }, 120);

    try {
      const processed = await uploadEvidenceFiles(
        staged.map((entry) => ({
          file: entry.file,
          kindOverride: entry.kind,
          description,
          caseId: targetCaseId,
          uploadedBy: user?.fullName || 'TraceX User',
          uploadedByRole: user?.role || 'user',
        }))
      );
      window.clearInterval(timer);
      setProgress(100);
      setResults(processed);
      setStaged([]);
      setDescription('');
      onUploaded?.(processed);
      setTimeout(() => setProgress(null), 900);
    } catch {
      window.clearInterval(timer);
      setProgress(null);
      setError('Evidence registration failed. Please retry.');
    }
  };

  return (
    <div className="space-y-5">
      <RetroWindow
        title="Evidence Intake Wizard — SHA-256 Chain of Custody"
        icon={<PixelFloppyIcon size={16} />}
        titleBarVariant="navy"
        statusText={
          apiEnabled
            ? 'Live Backend Mode: computing SHA-256 & uploading to pipeline endpoint'
            : 'Local Schema Mode: computing SHA-256, parsing structured records & staging E# docs'
        }
      >
        <div className="space-y-4">
          {/* Supported schema kinds */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {SUPPORTED_BADGES.map((b) => (
              <div
                key={b.kind}
                className="bg-[#FFFDF5] border border-[#868682] px-2.5 py-1.5 text-center"
              >
                <p className="font-mono text-[11px] font-bold text-[#18254A]">{b.label}</p>
                <p className="font-mono text-[10px] text-[#555551]">{b.exts}</p>
              </div>
            ))}
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`border-2 border-dashed p-8 text-center transition-colors ${
              isDragging
                ? 'border-[#C9382B] bg-[#FCE8E6]'
                : 'border-[#18254A] bg-[#FFFDF5]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".mp3,.wav,.ogg,.m4a,.jpg,.jpeg,.png,.webp,.mp4,.mov,.avi,.txt,.csv,.json,.eml"
              onChange={(e) => addFiles(e.target.files)}
              className="hidden"
            />
            <Upload className="w-9 h-9 text-[#18254A] mx-auto mb-2" />
            <p className="font-serif font-bold text-lg text-[#18254A]">
              Drop digital evidence files here
            </p>
            <p className="text-xs font-mono text-[#555551] mt-1">
              Computes SHA-256 integrity hash • Assigns E# ID • Stages registered → perceived → understood
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <RetroButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Browse Computer...
              </RetroButton>
              <RetroButton type="button" variant="paper" size="sm" onClick={handleSamplePack}>
                Load Sample Ledger + Chat Pack
              </RetroButton>
            </div>
          </div>

          {/* Staged Files with editable schema kind */}
          {staged.length > 0 && (
            <div className="space-y-2">
              <p className="font-mono text-xs font-bold text-[#18254A]">
                STAGED FILES ({staged.length})
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {staged.map((entry, idx) => (
                  <div
                    key={`${entry.file.name}-${idx}`}
                    className="bg-[#FFFDF5] border border-[#18254A] p-2.5 flex items-center justify-between gap-2 shadow-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="win95-panel p-1.5 shrink-0">
                        {getIconForKind(entry.kind)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-bold text-[#18254A] truncate">
                          {entry.file.name}
                        </p>
                        <p className="font-mono text-[10px] text-[#555551]">
                          {entry.ext} • {formatBytes(entry.file.size || 2048)}
                        </p>
                      </div>
                    </div>

                    <select
                      value={entry.kind}
                      onChange={(e) => updateKind(idx, e.target.value as EvidenceKind)}
                      className="win95-inset px-2 py-1 text-[11px] font-mono bg-[#F3F0E8]"
                      aria-label={`Kind for ${entry.file.name}`}
                    >
                      {SCHEMA_EVIDENCE_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="win95-btn p-1 text-[#C9382B]"
                      aria-label={`Remove ${entry.file.name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Metadata inputs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                Target Investigation Database
              </label>
              <select
                value={targetCaseId}
                onChange={(e) => setTargetCaseId(e.target.value)}
                className="w-full win95-inset px-2.5 py-2 text-xs font-mono bg-[#FFFDF5]"
              >
                {caseRecords.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.caseCode} ({c.dbName})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                Chain of Custody Notes
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Bank CSV export or WhatsApp backup from seized handset..."
                className="w-full win95-inset px-3 py-2 text-xs bg-[#FFFDF5]"
              />
            </div>
          </div>

          {progress !== null && (
            <div className="win95-inset p-2 bg-[#FFFDF5]">
              <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                <span>Computing SHA-256 &amp; registering evidence...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-3 bg-[#E2E2DE] border border-[#868682]">
                <div
                  className="h-full bg-[#243F88] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="bg-[#FCE8E6] border border-[#C9382B] px-3 py-2 flex items-center gap-2 text-xs font-mono text-[#C9382B]">
              <FileWarning className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {results && (
            <div className="space-y-2">
              {results.map((r) => (
                <div
                  key={r.evidence._id}
                  className={`border px-3 py-2.5 flex items-start gap-2 text-xs font-mono ${
                    r.duplicateOf
                      ? 'bg-[#FFF8C5] border-[#D4B85A] text-[#18254A]'
                      : 'bg-[#E6F4EA] border-[#2A4D3E] text-[#18254A]'
                  }`}
                >
                  {r.duplicateOf ? (
                    <ShieldAlert className="w-4 h-4 text-[#C9382B] shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#2A4D3E] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="font-bold">
                      {r.evidence._id} • {r.evidence.orig_name} ({r.evidence.kind}) — stage:{' '}
                      {r.evidence.stage}
                    </p>
                    <p className="text-[10px] text-[#555551] break-all">
                      sha256: {r.evidence.sha256}
                      {r.duplicateOf && ` • DUPLICATE HASH MATCHES ${r.duplicateOf}`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <RetroButton
              type="button"
              variant="danger"
              size="md"
              onClick={handleProcess}
              disabled={progress !== null}
            >
              Register &amp; Process Evidence
            </RetroButton>
          </div>
        </div>
      </RetroWindow>
    </div>
  );
};
