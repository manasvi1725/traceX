import React, { useState } from 'react';
import { ShieldAlert, CheckCircle2, XCircle, MapPin, Phone, FileText } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { DetectiveMagnifier, RedPushpin } from '@/components/retro/PixelIcons';
import { EvidenceArtwork } from '@/components/evidence/EvidenceArtwork';
import { useData } from '@/context/DataContext';
import { SuspectProfile } from '@/types/tracex';

export const SuspectDatabasePage: React.FC = () => {
  const { suspects, evidence, verifySuspectIdentity } = useData();
  const [selectedSuspectId, setSelectedSuspectId] = useState<string>(suspects[3]?.id || suspects[0]?.id);
  const [labelInput, setLabelInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const selected: SuspectProfile =
    suspects.find((s) => s.id === selectedSuspectId) || suspects[0];

  const linkedEvidence = evidence.filter((e) =>
    selected.associatedEvidenceIds.includes(e.id)
  );
  const callLogs = linkedEvidence.filter((e) => e.category === 'call_log');
  const chats = linkedEvidence.filter((e) => e.category === 'chat');

  const handleAction = (action: 'confirm' | 'reject' | 'label') => {
    if (action === 'label' && !labelInput.trim()) {
      setFeedback('Enter a name or investigator label before saving.');
      return;
    }
    verifySuspectIdentity(selected.id, action, {
      name: labelInput,
      notes: noteInput,
    });
    setFeedback(
      action === 'reject'
        ? 'Proposed association rejected and logged.'
        : 'Manual identity verification saved and synced to Knowledge Graph.'
    );
    setLabelInput('');
    setNoteInput('');
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <DashboardLayout
      title="Suspect Database & Manual Identity Verification"
      subtitle="Investigator-controlled suspect dossiers — facial captures never auto-identify individuals"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left List of Suspect Polaroid Cards */}
        <div className="lg:col-span-5 space-y-3">
          {suspects.map((s) => {
            const isSelected = s.id === selected.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSuspectId(s.id);
                  setFeedback(null);
                }}
                className={`w-full text-left bg-[#FFFDF5] p-3.5 border-2 transition-all relative ${
                  isSelected
                    ? 'border-[#C9382B] shadow-[4px_4px_0_#18254A]'
                    : 'border-[#868682] hover:border-[#18254A]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Avatar / Surveillance Thumb */}
                  <div className="w-16 h-16 border border-[#18254A] overflow-hidden shrink-0 bg-[#18254A] flex items-center justify-center">
                    {s.identityStatus === 'unidentified' ? (
                      <EvidenceArtwork kind="suspect" />
                    ) : (
                      <span className="font-serif font-bold text-xl text-[#FFFDF5]">
                        {s.label
                          .split(' ')
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#555551]">
                        {s.id}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 font-mono text-[10px] uppercase border ${
                          s.identityStatus === 'verified'
                            ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                            : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B] font-bold'
                        }`}
                      >
                        {s.identityStatus}
                      </span>
                    </div>
                    <h3 className="font-serif font-bold text-base text-[#18254A] truncate mt-0.5">
                      {s.label}
                    </h3>
                    <p className="font-mono text-[11px] text-[#555551] truncate">
                      Phones: {s.phoneNumbers.join(', ')}
                    </p>
                    <p className="font-mono text-[11px] text-[#243F88] mt-1">
                      {s.associatedEvidenceIds.length} associated evidence • Risk: {s.riskLevel}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Detailed Suspect Dossier */}
        <div className="lg:col-span-7">
          <RetroWindow
            title={`Suspect Profile — ${selected.id}: ${selected.label}`}
            icon={<DetectiveMagnifier size={16} />}
            titleBarVariant={selected.identityStatus === 'unidentified' ? 'crimson' : 'navy'}
            statusText={`Identity Status: ${selected.identityStatus.toUpperCase()} • Human verification enforced`}
            bodyClassName="bg-[#FFFDF5] space-y-5"
          >
            {/* Unidentified Face Manual Verification Box */}
            {selected.identityStatus === 'unidentified' && (
              <div className="border-2 border-[#C9382B] bg-[#FCE8E6] p-4 space-y-3 relative">
                <div className="absolute -top-3 right-4">
                  <RedPushpin size={22} />
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-[#C9382B] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-serif font-extrabold text-lg text-[#18254A]">
                      Do you recognize this person?
                    </h3>
                    <p className="text-xs text-[#242424] mt-0.5">
                      An unidentified face was detected in <strong>EV-101</strong>. TraceX never
                      automatically identifies real individuals. Review the still and manually add
                      a verified label or reject the proposed link.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div className="h-44 border-2 border-[#18254A] overflow-hidden bg-[#18254A]">
                    <EvidenceArtwork kind="suspect" />
                  </div>
                  <div className="space-y-2.5">
                    <div>
                      <label className="block font-mono text-[11px] font-bold text-[#18254A] mb-1">
                        Assign Name or Label
                      </label>
                      <input
                        type="text"
                        value={labelInput}
                        onChange={(e) => setLabelInput(e.target.value)}
                        placeholder="e.g., Marcus Halvorsen (or Dock Alias)"
                        className="w-full win95-inset px-2.5 py-1.5 text-xs bg-[#FFFDF5]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[11px] font-bold text-[#18254A] mb-1">
                        Investigator Notes
                      </label>
                      <textarea
                        rows={2}
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Basis for identification or rejection..."
                        className="w-full win95-inset px-2.5 py-1.5 text-xs bg-[#FFFDF5]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <RetroButton
                        variant="primary"
                        size="sm"
                        onClick={() => handleAction('label')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Label
                      </RetroButton>
                      <RetroButton
                        variant="default"
                        size="sm"
                        onClick={() => handleAction('reject')}
                      >
                        <XCircle className="w-3.5 h-3.5 text-[#C9382B]" /> Reject Link
                      </RetroButton>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {feedback && (
              <div className="bg-[#E6F4EA] border border-[#2A4D3E] px-3 py-2 text-xs font-mono text-[#2A4D3E]">
                {feedback}
              </div>
            )}

            {/* Suspect Core Info */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="win95-inset p-3 bg-[#F3F0E8]">
                <p className="font-mono text-[10px] text-[#555551] flex items-center gap-1">
                  <Phone className="w-3 h-3" /> PHONE NUMBERS
                </p>
                <p className="font-mono font-bold text-[#18254A] mt-1">
                  {selected.phoneNumbers.join(', ')}
                </p>
              </div>
              <div className="win95-inset p-3 bg-[#F3F0E8]">
                <p className="font-mono text-[10px] text-[#555551] flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> RELATED LOCATIONS
                </p>
                <p className="font-mono font-bold text-[#18254A] mt-1">
                  {selected.relatedLocations.join(', ')}
                </p>
              </div>
              <div className="win95-inset p-3 bg-[#F3F0E8]">
                <p className="font-mono text-[10px] text-[#555551] flex items-center gap-1">
                  <FileText className="w-3 h-3" /> LINKED RECORDS
                </p>
                <p className="font-mono font-bold text-[#18254A] mt-1">
                  {callLogs.length} call log(s) • {chats.length} chat(s)
                </p>
              </div>
            </div>

            {/* Case Notes */}
            <div className="win95-inset p-3 bg-[#F3F0E8]">
              <p className="font-mono text-[11px] font-bold text-[#18254A] uppercase mb-1">
                Dossier Notes
              </p>
              <p className="text-xs text-[#242424] whitespace-pre-line leading-relaxed">
                {selected.notes}
              </p>
            </div>

            {/* Associated Evidence & Timeline */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="font-mono text-xs font-bold text-[#18254A] mb-2">
                  ASSOCIATED EVIDENCE ({linkedEvidence.length})
                </p>
                <div className="space-y-1.5">
                  {linkedEvidence.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-2 border border-[#C6C6C2] bg-[#F3F0E8] text-xs font-mono"
                    >
                      <span className="font-bold text-[#C9382B]">{ev.id}</span> — {ev.fileName}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-mono text-xs font-bold text-[#18254A] mb-2">
                  LINKED ACTIVITY TIMELINE
                </p>
                <div className="space-y-2">
                  {selected.timeline.map((t, i) => (
                    <div
                      key={i}
                      className="border-l-2 border-[#C9382B] pl-2.5 text-xs"
                    >
                      <p className="font-mono text-[10px] text-[#243F88] font-bold">
                        {t.time} • {t.evidenceId}
                      </p>
                      <p className="text-[#242424]">{t.event}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </RetroWindow>
        </div>
      </div>
    </DashboardLayout>
  );
};
