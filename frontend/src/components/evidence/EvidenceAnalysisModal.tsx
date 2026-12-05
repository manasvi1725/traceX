import React, { useState } from 'react';
import { Play, Pause, AlertTriangle, ShieldAlert } from 'lucide-react';
import {
  PixelCassetteIcon,
  PixelJpegIcon,
  PixelMovieIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
} from '@/components/retro/PixelIcons';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { EvidenceArtwork } from '@/components/evidence/EvidenceArtwork';
import { EvidenceItem } from '@/types/tracex';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

interface EvidenceAnalysisModalProps {
  item: EvidenceItem | null;
  onClose: () => void;
}

export const EvidenceAnalysisModal: React.FC<EvidenceAnalysisModalProps> = ({ item, onClose }) => {
  const [playing, setPlaying] = useState(false);
  const [selectedFrameIdx, setSelectedFrameIdx] = useState(0);

  if (!item) return null;

  const getIcon = () => {
    switch (item.category) {
      case 'audio':
        return <PixelCassetteIcon size={16} />;
      case 'image':
        return <PixelJpegIcon size={16} />;
      case 'video':
        return <PixelMovieIcon size={16} />;
      case 'call_log':
      case 'chat':
        return <PixelPhoneIcon size={16} />;
      default:
        return <PixelNotepadIcon size={16} />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#18254A]/65 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div className="w-full max-w-3xl my-auto" onClick={(e) => e.stopPropagation()}>
        <RetroWindow
          title={`Evidence Inspection — ${item.id}: ${item.fileName}`}
          icon={getIcon()}
          onClose={onClose}
          showMenuBar
          menuItems={['File', 'Analyze', 'Entities', 'Verify']}
          statusText={`Source: ${item.source} • Uploaded ${item.uploadDate} • Size: ${item.fileSize}`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto retro-scroll pr-1">
            {/* Human Verification Banner */}
            <div className="bg-[#FFF8C5] border-2 border-[#D4B85A] px-3 py-2 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-[#C9382B] shrink-0 mt-0.5" />
              <p className="font-mono text-[#242424]">
                <strong>HUMAN VERIFICATION REQUIRED:</strong> Automated findings below are
                potential investigative leads only and must be verified by an authorized analyst.
              </p>
            </div>

            {/* Metadata Header */}
            <div className="win95-inset p-3 bg-[#FFFDF5] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif font-bold text-lg text-[#18254A]">{item.fileName}</h3>
                <p className="text-xs text-[#555551]">{item.description}</p>
              </div>
              <span className="px-2.5 py-1 bg-[#18254A] text-[#FFFDF5] font-mono text-xs uppercase">
                {item.category.replace('_', ' ')} • {item.status}
              </span>
            </div>

            {/* AUDIO VIEW */}
            {item.category === 'audio' && item.audioAnalysis && (
              <div className="space-y-3">
                <div className="win95-panel p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <RetroButton
                      variant="primary"
                      size="sm"
                      onClick={() => setPlaying((p) => !p)}
                    >
                      {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {playing ? 'Pause Audio' : 'Play Intercept'}
                    </RetroButton>
                    <span className="font-mono text-xs text-[#18254A]">
                      Duration: {item.audioAnalysis.duration} • {item.audioAnalysis.sampleRate}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#C9382B]">
                    {playing ? '▶ Playing waveform simulation...' : 'Ready'}
                  </span>
                </div>

                {item.artworkKey && (
                  <div className="h-36 border border-[#18254A] overflow-hidden">
                    <EvidenceArtwork kind={item.artworkKey} />
                  </div>
                )}

                <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2">
                  <p className="font-mono text-xs font-bold text-[#18254A] uppercase">
                    Speech-to-Text Transcript
                  </p>
                  {item.audioAnalysis.transcript.map((seg, i) => (
                    <div
                      key={i}
                      className={`p-2 border-l-4 text-xs ${
                        seg.flagged
                          ? 'bg-[#FCE8E6] border-[#C9382B]'
                          : 'bg-[#F3F0E8] border-[#243F88]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-[#18254A]">
                        <span>[{seg.time}]</span>
                        <span>{seg.speaker}</span>
                        {seg.flagged && <span className="text-[#C9382B]">• LEAD FLAGGED</span>}
                      </div>
                      <p className="mt-1 text-[#242424]">{seg.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* IMAGE VIEW */}
            {item.category === 'image' && item.imageAnalysis && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="border-2 border-[#18254A] bg-[#18254A] h-56 overflow-hidden">
                  <EvidenceArtwork kind={item.artworkKey || 'suspect'} />
                </div>
                <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2.5 text-xs">
                  <p className="font-mono font-bold text-[#18254A]">
                    {item.imageAnalysis.resolution} • {item.imageAnalysis.cameraMeta}
                  </p>
                  <div>
                    <p className="font-mono text-[11px] font-bold text-[#555551] uppercase mb-1">
                      Detected Objects
                    </p>
                    <div className="space-y-1">
                      {item.imageAnalysis.detectedObjects.map((obj, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between bg-[#F3F0E8] px-2 py-1 border border-[#C6C6C2] font-mono"
                        >
                          <span>{obj.label}</span>
                          <span className="text-[#243F88]">{Math.round(obj.confidence * 100)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-bold text-[#555551] uppercase mb-1">
                      Extracted OCR Text
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {item.imageAnalysis.extractedText.map((txt) => (
                        <span
                          key={txt}
                          className="px-2 py-0.5 bg-[#18254A] text-[#FFFDF5] font-mono text-[11px]"
                        >
                          {txt}
                        </span>
                      ))}
                    </div>
                  </div>
                  {item.imageAnalysis.faceDetected && (
                    <div className="bg-[#FCE8E6] border border-[#C9382B] p-2 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#C9382B] shrink-0 mt-0.5" />
                      <p className="font-mono text-[11px] text-[#C9382B]">
                        {item.imageAnalysis.faceVerificationNote}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* VIDEO VIEW */}
            {item.category === 'video' && item.videoAnalysis && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="border-2 border-[#18254A] h-52 overflow-hidden bg-[#18254A]">
                    <EvidenceArtwork kind={item.artworkKey || 'cctv'} />
                  </div>
                  <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2">
                    <p className="font-mono text-xs font-bold text-[#18254A]">
                      Keyframes ({item.videoAnalysis.duration} @ {item.videoAnalysis.fps}fps)
                    </p>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto retro-scroll">
                      {item.videoAnalysis.frames.map((fr, idx) => (
                        <button
                          key={fr.timestamp}
                          type="button"
                          onClick={() => setSelectedFrameIdx(idx)}
                          className={`w-full text-left p-2 border text-xs ${
                            selectedFrameIdx === idx
                              ? 'bg-[#18254A] text-[#FFFDF5] border-[#18254A]'
                              : fr.highlight
                              ? 'bg-[#FCE8E6] border-[#C9382B]'
                              : 'bg-[#F3F0E8] border-[#C6C6C2]'
                          }`}
                        >
                          <div className="font-mono text-[11px] font-bold">
                            [{fr.timestamp}] • {fr.objects.join(', ')}
                          </div>
                          <p className="mt-0.5">{fr.caption}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* CHAT VIEW */}
            {item.category === 'chat' && item.chatAnalysis && (
              <div className="win95-inset p-3 bg-[#FFFDF5] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C6C6C2] pb-2">
                  <span className="font-mono text-xs font-bold text-[#18254A]">
                    {item.chatAnalysis.platform}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {item.chatAnalysis.keywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-1.5 py-0.5 bg-[#FCE8E6] border border-[#C9382B] font-mono text-[10px] text-[#C9382B]"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  {item.chatAnalysis.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-2.5 border ${
                        m.flagged
                          ? 'bg-[#FCE8E6] border-[#C9382B]'
                          : 'bg-[#F3F0E8] border-[#C6C6C2]'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="font-bold text-[#18254A]">
                          {m.sender} {m.phone ? `(${m.phone})` : ''}
                        </span>
                        <span className="text-[#555551]">{m.time}</span>
                      </div>
                      <p className="text-xs mt-1 text-[#242424]">{m.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CALL LOG VIEW */}
            {item.category === 'call_log' && item.callLogAnalysis && (
              <div className="space-y-3">
                <div className="win95-inset p-3 bg-[#FFFDF5] overflow-x-auto">
                  <table className="w-full text-left font-mono text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#18254A] text-[#FFFDF5]">
                        <th className="p-2">Timestamp</th>
                        <th className="p-2">Caller</th>
                        <th className="p-2">Receiver</th>
                        <th className="p-2">Duration</th>
                        <th className="p-2">Cell Tower</th>
                      </tr>
                    </thead>
                    <tbody>
                      {item.callLogAnalysis.records.map((rec) => (
                        <tr
                          key={rec.id}
                          className={`border-b border-[#C6C6C2] ${
                            rec.flagged ? 'bg-[#FCE8E6] font-bold' : ''
                          }`}
                        >
                          <td className="p-2">{rec.timestamp}</td>
                          <td className="p-2">{rec.caller}</td>
                          <td className="p-2">{rec.receiver}</td>
                          <td className="p-2">{rec.durationSec}s</td>
                          <td className="p-2">{rec.tower}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="win95-inset p-3 bg-[#FFFDF5]">
                  <p className="font-mono text-xs font-bold text-[#18254A] mb-2">
                    Communication Frequency
                  </p>
                  <div className="h-36">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={item.callLogAnalysis.frequencySummary}>
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#243F88" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {/* DOCUMENT VIEW */}
            {item.category === 'document' && item.documentAnalysis && (
              <div className="win95-inset p-4 bg-[#FFFDF5] space-y-3">
                <p className="font-mono text-xs font-bold text-[#18254A]">
                  Extracted Excerpt ({item.documentAnalysis.pageCount} page(s))
                </p>
                <p className="font-serif text-sm leading-relaxed text-[#242424] bg-[#F3F0E8] p-3 border border-[#C6C6C2]">
                  {item.documentAnalysis.excerpt}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {item.documentAnalysis.highlights.map((h) => (
                    <span
                      key={h}
                      className="px-2 py-0.5 bg-[#FFF8C5] border border-[#D4B85A] font-mono text-[11px]"
                    >
                      {h}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Extracted Entities Footer */}
            <div className="win95-panel p-3">
              <p className="font-mono text-xs font-bold text-[#18254A] mb-2">
                EXTRACTED ENTITIES ({item.extractedEntities.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {item.extractedEntities.map((ent) => (
                  <span
                    key={ent.id}
                    className={`px-2 py-1 text-xs font-mono border ${
                      ent.verified
                        ? 'bg-[#FFFDF5] border-[#2A4D3E] text-[#18254A]'
                        : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                    }`}
                  >
                    {ent.type.toUpperCase()}: {ent.value} ({Math.round(ent.confidence * 100)}%)
                  </span>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <RetroButton variant="default" size="sm" onClick={onClose}>
                Close Window
              </RetroButton>
            </div>
          </div>
        </RetroWindow>
      </div>
    </div>
  );
};
