import React, { useRef, useState } from 'react';
import { Upload, CheckCircle2, FileWarning, X } from 'lucide-react';
import {
  PixelCassetteIcon,
  PixelFloppyIcon,
  PixelJpegIcon,
  PixelMovieIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
} from '@/components/retro/PixelIcons';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { detectEvidenceCategory, useData } from '@/context/DataContext';
import { useAuth } from '@/context/AuthContext';
import { EvidenceCategory, EvidenceItem } from '@/types/tracex';
import { formatBytes } from '@/lib/utils';

interface EvidenceUploadPanelProps {
  onUploaded?: (items: EvidenceItem[]) => void;
}

const SUPPORTED_BADGES = [
  { label: 'Audio', exts: 'MP3, WAV, OGG' },
  { label: 'Images', exts: 'JPG, JPEG, PNG' },
  { label: 'Videos', exts: 'MP4, MOV' },
  { label: 'Documents', exts: 'PDF, TXT' },
  { label: 'Call Logs', exts: 'CSV, JSON' },
  { label: 'Chat Exports', exts: 'TXT, JSON' },
];

export const EvidenceUploadPanel: React.FC<EvidenceUploadPanelProps> = ({ onUploaded }) => {
  const { user } = useAuth();
  const { cases, activeCaseId, uploadAndProcessEvidence } = useData();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [description, setDescription] = useState('');
  const [targetCaseId, setTargetCaseId] = useState(activeCaseId);
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successItems, setSuccessItems] = useState<EvidenceItem[] | null>(null);

  const addFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setSuccessItems(null);
    const list = Array.from(files);
    setSelectedFiles((prev) => [...prev, ...list]);
  };

  const handleSamplePack = () => {
    // Allow instant testing even without picking local OS files
    const sample1 = new File(['Sample pier 4 chat referencing +1-555-0194'], 'pier4_chat_dump.txt', {
      type: 'text/plain',
    });
    const sample2 = new File(['Sample audio stub'], 'harbor_radio_clip.wav', {
      type: 'audio/wav',
    });
    setSelectedFiles((prev) => [...prev, sample1, sample2]);
    if (!description) {
      setDescription('Field capture near Pier 4 referencing +1-555-0194.');
    }
    setSuccessItems(null);
    setError(null);
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const getIconForCategory = (cat: EvidenceCategory) => {
    switch (cat) {
      case 'audio':
        return <PixelCassetteIcon size={24} />;
      case 'image':
        return <PixelJpegIcon size={24} />;
      case 'video':
        return <PixelMovieIcon size={24} />;
      case 'call_log':
      case 'chat':
        return <PixelPhoneIcon size={24} />;
      default:
        return <PixelNotepadIcon size={24} />;
    }
  };

  const handleProcess = async () => {
    setError(null);
    if (selectedFiles.length === 0) {
      setError('Select or drop at least one evidence file before processing.');
      return;
    }
    setProgress(15);
    const timer = window.setInterval(() => {
      setProgress((prev) => (prev !== null && prev < 85 ? prev + 15 : prev));
    }, 140);

    try {
      const processed = await uploadAndProcessEvidence(
        selectedFiles.map((file) => ({
          file,
          description,
          caseId: targetCaseId,
          uploadedBy: user?.fullName || 'TraceX User',
          uploadedByRole: user?.role || 'user',
        }))
      );
      window.clearInterval(timer);
      setProgress(100);
      setSuccessItems(processed);
      setSelectedFiles([]);
      setDescription('');
      onUploaded?.(processed);
      setTimeout(() => setProgress(null), 900);
    } catch {
      window.clearInterval(timer);
      setProgress(null);
      setError('Upload indexing failed. Please retry.');
    }
  };

  return (
    <div className="space-y-5">
      <RetroWindow
        title="Evidence Intake Wizard — Drag & Drop Uploader"
        icon={<PixelFloppyIcon size={16} />}
        titleBarVariant="navy"
        statusText="Simulated prototype intake: adds files to repository & links new nodes in Knowledge Graph"
      >
        <div className="space-y-4">
          {/* Supported formats */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {SUPPORTED_BADGES.map((b) => (
              <div
                key={b.label}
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
              accept=".mp3,.wav,.ogg,.jpg,.jpeg,.png,.mp4,.mov,.pdf,.txt,.csv,.json"
              onChange={(e) => addFiles(e.target.files)}
              className="hidden"
            />
            <Upload className="w-9 h-9 text-[#18254A] mx-auto mb-2" />
            <p className="font-serif font-bold text-lg text-[#18254A]">
              Drop digital evidence files here
            </p>
            <p className="text-xs font-mono text-[#555551] mt-1">
              Supports multiple files • Automatic format &amp; category detection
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
                Load Sample Evidence Pack
              </RetroButton>
            </div>
          </div>

          {/* Staged Document Cards */}
          {selectedFiles.length > 0 && (
            <div className="space-y-2">
              <p className="font-mono text-xs font-bold text-[#18254A]">
                STAGED FILES ({selectedFiles.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {selectedFiles.map((file, idx) => {
                  const detected = detectEvidenceCategory(file.name);
                  return (
                    <div
                      key={`${file.name}-${idx}`}
                      className="bg-[#FFFDF5] border border-[#18254A] p-2.5 flex items-center justify-between gap-2 shadow-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="win95-panel p-1.5 shrink-0">
                          {getIconForCategory(detected.category)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-bold text-[#18254A] truncate">
                            {file.name}
                          </p>
                          <p className="font-mono text-[10px] text-[#555551]">
                            {detected.ext} • {detected.category.toUpperCase()} •{' '}
                            {formatBytes(file.size || 2048)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="win95-btn p-1 text-[#C9382B]"
                        aria-label={`Remove ${file.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Metadata inputs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                Assign to Investigation
              </label>
              <select
                value={targetCaseId}
                onChange={(e) => setTargetCaseId(e.target.value)}
                className="w-full win95-inset px-2.5 py-2 text-xs font-mono bg-[#FFFDF5]"
              >
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.caseCode} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                Evidence Description / Field Notes
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Pier 4 dashcam clip or chat referencing +1-555-0194..."
                className="w-full win95-inset px-3 py-2 text-xs bg-[#FFFDF5] focus:outline-none focus:ring-2 focus:ring-[#243F88]"
              />
            </div>
          </div>

          {/* Progress Bar */}
          {progress !== null && (
            <div className="win95-inset p-2 bg-[#FFFDF5]">
              <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                <span>Indexing file &amp; checking entity matches...</span>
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

          {successItems && (
            <div className="bg-[#E6F4EA] border border-[#2A4D3E] px-3 py-2.5 flex items-start gap-2 text-xs font-mono text-[#18254A]">
              <CheckCircle2 className="w-4 h-4 text-[#2A4D3E] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  {successItems.length} file(s) staged &amp; linked as unverified leads!
                </p>
                <p className="text-[11px] text-[#555551] mt-0.5">
                  Note: Prototype client-side extraction used. Connect a backend AI worker for live
                  ASR/OCR inference.
                </p>
              </div>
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
              Upload and Process
            </RetroButton>
          </div>
        </div>
      </RetroWindow>
    </div>
  );
};
