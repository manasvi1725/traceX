import React, { useMemo, useState } from 'react';
import { Play, Pause, AlertTriangle, ShieldAlert, Mail, MessageSquare, ArrowRight } from 'lucide-react';
import {
  PixelCassetteIcon,
  PixelJpegIcon,
  PixelMovieIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
} from '@/components/retro/PixelIcons';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { EvidenceArtwork } from '@/components/evidence/EvidenceArtwork';
import { useData } from '@/context/DataContext';
import { CaseRecord, EvidenceDoc } from '@/types/tracex';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

interface EvidenceAnalysisModalProps {
  item: EvidenceDoc | null;
  caseRecord?: CaseRecord;
  onClose: () => void;
}

export const EvidenceAnalysisModal: React.FC<EvidenceAnalysisModalProps> = ({
  item,
  caseRecord,
  onClose,
}) => {
  const { activeCase } = useData();
  const [playing, setPlaying] = useState(false);
  const [selectedFrameIdx, setSelectedFrameIdx] = useState(0);

  const record = caseRecord || activeCase;
  const col = record.collections;
  const meta = item ? record.evidenceMeta[item._id] : undefined;

  const personName = (pid?: string | null) => {
    if (!pid) return 'Unassigned';
    const found = col.persons.find((p) => p._id === pid);
    return found ? `${found._id}: ${found.name}` : pid;
  };

  const relatedFaces = useMemo(() => {
    if (!item || item.kind !== 'image') return [];
    return col.faces.filter((f) => record.faceEvidenceMap[f._id] === item._id);
  }, [item, col.faces, record.faceEvidenceMap]);

  const relatedUtterances = useMemo(() => {
    if (!item || item.kind !== 'audio') return [];
    return col.utterances.filter((u) => u.evidence_id === item._id);
  }, [item, col.utterances]);

  const relatedCalls = useMemo(() => {
    if (!item || item.kind !== 'calllog') return [];
    return col.calls.filter((c) => c.evidence_id === item._id);
  }, [item, col.calls]);

  const callFreq = useMemo(() => {
    const map = new Map<string, number>();
    relatedCalls.forEach((c) => {
      const key = `${c.a.slice(-4)} ↔ ${c.b.slice(-4)}`;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries()).map(([label, count]) => ({ label, count }));
  }, [relatedCalls]);

  const relatedMessages = useMemo(() => {
    if (!item || item.kind !== 'chat') return [];
    return col.messages.filter((m) => m.evidence_id === item._id);
  }, [item, col.messages]);

  const relatedTxns = useMemo(() => {
    if (!item || item.kind !== 'transactions') return [];
    return col.transactions.filter((t) => t.evidence_id === item._id);
  }, [item, col.transactions]);

  const corroboratedEdges = useMemo(() => {
    if (!item) return [];
    return col.edges.filter((e) => e.evidence.includes(item._id));
  }, [item, col.edges]);

  if (!item) return null;

  const getIcon = () => {
    switch (item.kind) {
      case 'audio':
        return <PixelCassetteIcon size={16} />;
      case 'image':
        return <PixelJpegIcon size={16} />;
      case 'video':
        return <PixelMovieIcon size={16} />;
      case 'calllog':
      case 'chat':
        return <PixelPhoneIcon size={16} />;
      case 'transactions':
      default:
        return <PixelNotepadIcon size={16} />;
    }
  };

  const threshold = col.case.amount_threshold;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#18254A]/65 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div className="w-full max-w-3xl my-auto" onClick={(e) => e.stopPropagation()}>
        <RetroWindow
          title={`Evidence Inspection — ${item._id}: ${item.orig_name}`}
          icon={getIcon()}
          onClose={onClose}
          showMenuBar
          menuItems={['File', 'Perception', 'Entities', 'Custody']}
          statusText={`DB: ${record.dbName} • Stage: ${item.stage.toUpperCase()} • ${
            meta?.fileSize || 'Parsed'
          }`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto retro-scroll pr-1">
            {/* Human Verification Banner */}
            <div className="bg-[#FFF8C5] border-2 border-[#D4B85A] px-3 py-2 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-[#C9382B] shrink-0 mt-0.5" />
              <p className="font-mono text-[#242424]">
                <strong>HUMAN VERIFICATION REQUIRED:</strong> Automated perception outputs below
                require investigator review before final attribution.
              </p>
            </div>

            {/* Chain of Custody & Pipeline Stage */}
            <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif font-bold text-lg text-[#18254A]">{item.orig_name}</h3>
                  <p className="text-xs text-[#555551]">
                    {meta?.description || `Evidence ${item._id} (${item.kind})`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span className="px-2 py-0.5 bg-[#18254A] text-white uppercase">{item.kind}</span>
                  <span
                    className={`px-2 py-0.5 uppercase border ${
                      item.stage === 'understood'
                        ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                        : item.stage === 'perceived'
                        ? 'bg-[#FFF8C5] border-[#D4B85A] text-[#18254A]'
                        : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                    }`}
                  >
                    {item.stage}
                  </span>
                </div>
              </div>
              <p className="font-mono text-[10px] text-[#555551] break-all">
                <strong>sha256:</strong> {item.sha256}
              </p>
            </div>

            {/* AUDIO VIEW (voices + utterances) */}
            {item.kind === 'audio' && (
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
                      {meta?.audioMeta
                        ? `${meta.audioMeta.duration} • ${meta.audioMeta.sampleRate}`
                        : 'ECAPA Diarization + Utterances'}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#C9382B]">
                    {playing ? '▶ Playing audio stream...' : `${relatedUtterances.length} utterance(s)`}
                  </span>
                </div>

                <div className="h-32 border border-[#18254A] overflow-hidden">
                  <EvidenceArtwork kind="audio" />
                </div>

                <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2">
                  <p className="font-mono text-xs font-bold text-[#18254A] uppercase">
                    Utterances &amp; Voiceprint Clusters (voices / utterances)
                  </p>
                  {relatedUtterances.length === 0 ? (
                    <p className="font-mono text-xs text-[#555551]">
                      No utterances transcribed yet (stage: {item.stage}).
                    </p>
                  ) : (
                    relatedUtterances.map((utt) => {
                      const voice = col.voices.find((v) => v._id === utt.voice_id);
                      const unlinked = !voice?.person_id;
                      return (
                        <div
                          key={utt._id}
                          className={`p-2.5 border-l-4 text-xs ${
                            unlinked
                              ? 'bg-[#FCE8E6] border-[#C9382B]'
                              : 'bg-[#F3F0E8] border-[#243F88]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] font-bold text-[#18254A]">
                            <span>
                              [{utt.start.toFixed(1)}s – {utt.end.toFixed(1)}s] • {utt.voice_id}
                            </span>
                            <span className={unlinked ? 'text-[#C9382B]' : 'text-[#2A4D3E]'}>
                              {personName(voice?.person_id)}
                            </span>
                          </div>
                          <p className="mt-1 text-[#242424]">{utt.text}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* IMAGE VIEW (faces collection with crop_path, box, embedding) */}
            {item.kind === 'image' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="border-2 border-[#18254A] bg-[#18254A] h-56 overflow-hidden">
                  <EvidenceArtwork kind={meta?.artworkKey || 'suspect'} />
                </div>
                <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2.5 text-xs">
                  {meta?.imageMeta && (
                    <p className="font-mono font-bold text-[#18254A]">
                      {meta.imageMeta.resolution} • {meta.imageMeta.cameraMeta}
                    </p>
                  )}

                  <div>
                    <p className="font-mono text-[11px] font-bold text-[#555551] uppercase mb-1">
                      Detected Face Crops (faces: {relatedFaces.length})
                    </p>
                    {relatedFaces.length === 0 ? (
                      <p className="font-mono text-[11px] text-[#555551]">
                        No enrolled or detected face crops indexed for {item._id}.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {relatedFaces.map((f) => (
                          <div
                            key={f._id}
                            className={`p-2 border font-mono text-[11px] ${
                              f.person_id
                                ? 'bg-[#E6F4EA] border-[#2A4D3E]'
                                : 'bg-[#FCE8E6] border-[#C9382B]'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold">
                              <span>
                                {f._id} → {personName(f.person_id)}
                              </span>
                              <span>{f.embedding.length}D FaceNet</span>
                            </div>
                            <p className="text-[10px] text-[#555551]">
                              box: [{f.box.join(', ')}]
                            </p>
                            <p className="text-[10px] text-[#243F88] truncate">{f.crop_path}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {relatedFaces.some((f) => !f.person_id) && (
                    <div className="bg-[#FCE8E6] border border-[#C9382B] p-2 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#C9382B] shrink-0 mt-0.5" />
                      <p className="font-mono text-[11px] text-[#C9382B]">
                        Unassigned facial crop detected. Open Persons Directory to identify or mark{' '}
                        <code>unknown_confirmed</code>.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* VIDEO VIEW */}
            {item.kind === 'video' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="border-2 border-[#18254A] h-52 overflow-hidden bg-[#18254A]">
                  <EvidenceArtwork kind="cctv" />
                </div>
                <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2">
                  <p className="font-mono text-xs font-bold text-[#18254A]">
                    Video Stream ({meta?.videoMeta?.duration || 'Pending'} @{' '}
                    {meta?.videoMeta?.fps || 24}fps)
                  </p>
                  {meta?.videoMeta?.frames?.map((fr, idx) => (
                    <button
                      key={fr.timestamp}
                      type="button"
                      onClick={() => setSelectedFrameIdx(idx)}
                      className={`w-full text-left p-2 border text-xs ${
                        selectedFrameIdx === idx
                          ? 'bg-[#18254A] text-[#FFFDF5] border-[#18254A]'
                          : 'bg-[#F3F0E8] border-[#C6C6C2]'
                      }`}
                    >
                      <div className="font-mono text-[11px] font-bold">
                        [{fr.timestamp}] • {fr.objects.join(', ')}
                      </div>
                      <p className="mt-0.5">{fr.caption}</p>
                    </button>
                  )) || (
                    <p className="font-mono text-xs text-[#555551]">
                      Pipeline stage: {item.stage}. Frame crops will appear once perceived.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* CHAT & EMAIL MESSAGES VIEW (messages) */}
            {item.kind === 'chat' && (
              <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2.5">
                <p className="font-mono text-xs font-bold text-[#18254A] uppercase">
                  Parsed Electronic Messages ({relatedMessages.length} records)
                </p>
                {relatedMessages.length === 0 ? (
                  <p className="font-mono text-xs text-[#555551]">
                    No parsed chat or email messages linked to {item._id}.
                  </p>
                ) : (
                  relatedMessages.map((m) => (
                    <div
                      key={m._id}
                      className={`p-2.5 border ${
                        m.channel === 'email'
                          ? 'bg-[#EAE3D2] border-[#8A6D3B]'
                          : 'bg-[#F3F0E8] border-[#C6C6C2]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#18254A]">
                          {m.channel === 'email' ? (
                            <Mail className="w-3.5 h-3.5 text-[#C9382B]" />
                          ) : (
                            <MessageSquare className="w-3.5 h-3.5 text-[#243F88]" />
                          )}
                          [{m.channel.toUpperCase()}] {m.sender}
                        </span>
                        <span className="text-[#555551]">{m.time}</span>
                      </div>
                      <p className="font-mono text-[10px] text-[#555551] mt-0.5">
                        To: {m.recipients.join(', ')}
                      </p>
                      <p className="text-xs mt-1.5 text-[#242424]">{m.body}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* CALL LOG VIEW (calls) */}
            {item.kind === 'calllog' && (
              <div className="space-y-3">
                <div className="win95-inset p-3 bg-[#FFFDF5] overflow-x-auto">
                  <table className="w-full text-left font-mono text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#18254A] text-[#FFFDF5]">
                        <th className="p-2">time</th>
                        <th className="p-2">a (Origin)</th>
                        <th className="p-2">b (Term)</th>
                        <th className="p-2">duration</th>
                        <th className="p-2">cell</th>
                      </tr>
                    </thead>
                    <tbody>
                      {relatedCalls.map((rec) => (
                        <tr key={rec._id} className="border-b border-[#C6C6C2]">
                          <td className="p-2">{rec.time}</td>
                          <td className="p-2 font-bold">{rec.a}</td>
                          <td className="p-2 font-bold">{rec.b}</td>
                          <td className="p-2">{rec.duration}s</td>
                          <td className="p-2">{rec.cell || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {callFreq.length > 0 && (
                  <div className="win95-inset p-3 bg-[#FFFDF5]">
                    <p className="font-mono text-xs font-bold text-[#18254A] mb-2">
                      Call Pair Frequency
                    </p>
                    <div className="h-36">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={callFreq}>
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="count" fill="#243F88" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TRANSACTIONS LEDGER VIEW (transactions) */}
            {item.kind === 'transactions' && (
              <div className="win95-inset p-3 bg-[#FFFDF5] space-y-2 overflow-x-auto">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs font-bold text-[#18254A] uppercase">
                    Double-Entry Financial Transactions ({relatedTxns.length})
                  </p>
                  {threshold !== undefined && (
                    <span className="px-2 py-0.5 bg-[#FCE8E6] border border-[#C9382B] font-mono text-[10px] text-[#C9382B]">
                      Flagging amount ≥ ₹{threshold.toLocaleString()}
                    </span>
                  )}
                </div>
                <table className="w-full text-left font-mono text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#18254A] text-[#FFFDF5]">
                      <th className="p-2">ID</th>
                      <th className="p-2">src → dst</th>
                      <th className="p-2">amount</th>
                      <th className="p-2">time</th>
                      <th className="p-2">ref</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relatedTxns.map((tx) => {
                      const flagged = threshold !== undefined && tx.amount >= threshold;
                      return (
                        <tr
                          key={tx._id}
                          className={`border-b border-[#C6C6C2] ${
                            flagged ? 'bg-[#FCE8E6] font-bold' : ''
                          }`}
                        >
                          <td className="p-2">{tx._id}</td>
                          <td className="p-2">
                            <span className="inline-flex items-center gap-1">
                              {tx.src} <ArrowRight className="w-3 h-3" /> {tx.dst}
                            </span>
                          </td>
                          <td className="p-2 text-[#C9382B]">₹{tx.amount.toLocaleString()}</td>
                          <td className="p-2">{tx.time}</td>
                          <td className="p-2">{tx.ref || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Corroborated Graph Edges Footer */}
            <div className="win95-panel p-3">
              <p className="font-mono text-xs font-bold text-[#18254A] mb-2">
                CORROBORATED KNOWLEDGE GRAPH EDGES ({corroboratedEdges.length})
              </p>
              {corroboratedEdges.length === 0 ? (
                <p className="font-mono text-[11px] text-[#555551]">
                  No graph edges currently reference {item._id}.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {corroboratedEdges.map((edge) => (
                    <span
                      key={edge._id}
                      className={`px-2 py-1 text-[11px] font-mono border ${
                        edge.verdict === 'supported'
                          ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                          : edge.verdict === 'weak'
                          ? 'bg-[#FFF8C5] border-[#D4B85A] text-[#18254A]'
                          : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                      }`}
                    >
                      {edge.src} —[{edge.type}]→ {edge.dst} ({edge.verdict})
                    </span>
                  ))}
                </div>
              )}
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
