import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Phone,
  FileText,
  Mic,
  AtSign,
  Landmark,
  Plus,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { DetectiveMagnifier, RedPushpin } from '@/components/retro/PixelIcons';
import { EvidenceArtwork } from '@/components/evidence/EvidenceArtwork';
import { useData } from '@/context/DataContext';
import {
  IdentifierType,
  PersonDoc,
  PersonRole,
  PersonStatus,
} from '@/types/tracex';

export const SuspectDatabasePage: React.FC = () => {
  const {
    activeCase,
    assignFaceToPerson,
    assignVoiceToPerson,
    upsertPerson,
    linkIdentifierToPerson,
    linkPhoneToPerson,
  } = useData();

  const col = activeCase.collections;
  const [roleFilter, setRoleFilter] = useState<'all' | PersonRole>('all');
  const [selectedPersonId, setSelectedPersonId] = useState<string>(
    col.persons.find((p) => p.status === 'unidentified')?._id || col.persons[0]?._id || ''
  );

  const [labelInput, setLabelInput] = useState('');
  const [aliasInput, setAliasInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [identType, setIdentType] = useState<IdentifierType>('email');
  const [identValue, setIdentValue] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  const filteredPersons = useMemo(() => {
    return col.persons.filter((p) => roleFilter === 'all' || p.role === roleFilter);
  }, [col.persons, roleFilter]);

  const selected: PersonDoc | undefined =
    col.persons.find((p) => p._id === selectedPersonId) || filteredPersons[0] || col.persons[0];

  const unassignedFaces = col.faces.filter((f) => !f.person_id);
  const unassignedVoices = col.voices.filter((v) => !v.person_id);

  const personFaces = selected ? col.faces.filter((f) => f.person_id === selected._id) : [];
  const personVoices = selected ? col.voices.filter((v) => v.person_id === selected._id) : [];
  const personUtterances = col.utterances.filter((u) =>
    personVoices.some((v) => v._id === u.voice_id)
  );
  const personIdentifiers = selected
    ? col.identifiers.filter((i) => i.person_id === selected._id)
    : [];
  const personPhones = selected
    ? col.phones.filter((ph) => ph.person_id === selected._id)
    : [];
  const personAccounts = selected
    ? col.accounts.filter((a) => a.person_id === selected._id)
    : [];

  const notify = (msg: string, isError = false) => {
    setFeedback(msg);
    setFeedbackIsError(isError);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleFaceResolve = async (
    faceId: string,
    mode: 'assign_existing' | 'new_person' | 'unknown_confirmed'
  ) => {
    if (mode === 'new_person' && !labelInput.trim()) {
      notify('Enter a name before creating a verified person.', true);
      return;
    }
    try {
      await assignFaceToPerson(activeCase.id, faceId, {
        personId: mode === 'assign_existing' && selected ? selected._id : null,
        newName: mode === 'new_person' ? labelInput.trim() : undefined,
        status: mode === 'unknown_confirmed' ? 'unknown_confirmed' : 'identified',
      });
      setLabelInput('');
      notify(
        mode === 'unknown_confirmed'
          ? `Face ${faceId} marked unknown_confirmed.`
          : `Face ${faceId} manually verified and linked.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Face assignment failed.', true);
    }
  };

  const handleVoiceResolve = async (
    voiceId: string,
    mode: 'assign_existing' | 'unknown_confirmed'
  ) => {
    try {
      await assignVoiceToPerson(activeCase.id, voiceId, {
        personId: mode === 'assign_existing' && selected ? selected._id : null,
        status: mode === 'unknown_confirmed' ? 'unknown_confirmed' : 'identified',
      });
      notify(`Voice cluster ${voiceId} updated.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Voice assignment failed.', true);
    }
  };

  const handleUpdateRoleOrStatus = async (role: PersonRole, status: PersonStatus) => {
    if (!selected) return;
    try {
      await upsertPerson(activeCase.id, { ...selected, role, status });
      notify(`Updated ${selected._id} (${role} / ${status}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Person could not be updated.', true);
    }
  };

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !aliasInput.trim()) return;
    const aliases = Array.from(new Set([...(selected.aliases || []), aliasInput.trim()]));
    try {
      await upsertPerson(activeCase.id, { ...selected, aliases });
      setAliasInput('');
      notify(`Alias added and normalized for ${selected._id}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Alias could not be added.', true);
    }
  };

  const handleAddPhone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !phoneInput.trim()) return;
    linkPhoneToPerson(activeCase.id, phoneInput.trim(), selected._id);
    setPhoneInput('');
    notify(`Normalized phone linked to ${selected._id}.`);
  };

  const handleAddIdentifier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !identValue.trim()) return;
    const val = identValue.trim();
    const id = val.startsWith(`${identType}:`) ? val : `${identType}:${val}`;
    linkIdentifierToPerson(activeCase.id, {
      _id: id,
      type: identType,
      person_id: selected._id,
    });
    setIdentValue('');
    notify(`Identifier ${id} linked to ${selected._id}.`);
  };

  return (
    <DashboardLayout
      title="Persons, Biometrics & Identifiers Directory"
      subtitle={`DB: ${activeCase.dbName} — Actors (persons), FaceNet crops (faces), ECAPA clusters (voices) & assets`}
    >
      <div className="space-y-4">
        {/* Role Filter + Unassigned Biometrics Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'suspect', 'victim', 'witness', 'unknown'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1 font-mono text-xs uppercase border ${
                  roleFilter === r
                    ? 'bg-[#18254A] text-white border-[#18254A]'
                    : 'bg-[#E2E2DE] text-[#242424] border-[#868682]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="font-mono text-xs text-[#C9382B] font-bold">
            {unassignedFaces.length} unassigned face(s) • {unassignedVoices.length} unassigned
            voice cluster(s)
          </div>
        </div>

        {/* Unassigned Face Verification Queue */}
        {unassignedFaces.length > 0 && (
          <RetroWindow
            title={`Manual Face Verification Queue (${unassignedFaces.length} pending)`}
            icon={<ShieldAlert className="w-4 h-4 text-white" />}
            titleBarVariant="crimson"
            bodyClassName="bg-[#FCE8E6] space-y-3"
          >
            {unassignedFaces.map((f) => {
              const evId = activeCase.faceEvidenceMap[f._id];
              return (
                <div
                  key={f._id}
                  className="bg-[#FFFDF5] border-2 border-[#C9382B] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center relative"
                >
                  <div className="absolute -top-3 right-4">
                    <RedPushpin size={20} />
                  </div>
                  <div className="md:col-span-3 h-36 border-2 border-[#18254A] bg-[#18254A] overflow-hidden">
                    <EvidenceArtwork kind="suspect" />
                  </div>
                  <div className="md:col-span-9 space-y-2.5">
                    <div>
                      <h3 className="font-serif font-extrabold text-lg text-[#18254A]">
                        Do you recognize this person? ({f._id})
                      </h3>
                      <p className="font-mono text-[11px] text-[#555551]">
                        Source: {evId || 'Unknown'} • box: [{f.box.join(', ')}] •{' '}
                        {f.embedding.length}-dim FaceNet • {f.crop_path}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 items-center">
                      <input
                        type="text"
                        value={labelInput}
                        onChange={(e) => setLabelInput(e.target.value)}
                        placeholder="Enter real name to create P#..."
                        className="win95-inset px-2.5 py-1.5 text-xs bg-[#FFFDF5] min-w-[210px]"
                      />
                      <RetroButton
                        variant="primary"
                        size="sm"
                        onClick={() => void handleFaceResolve(f._id, 'new_person')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Create &amp; Link Person
                      </RetroButton>
                      {selected && (
                        <RetroButton
                          variant="paper"
                          size="sm"
                          onClick={() => void handleFaceResolve(f._id, 'assign_existing')}
                        >
                          Link to {selected._id} ({selected.name})
                        </RetroButton>
                      )}
                      <RetroButton
                        variant="default"
                        size="sm"
                        onClick={() => void handleFaceResolve(f._id, 'unknown_confirmed')}
                      >
                        <XCircle className="w-3.5 h-3.5 text-[#C9382B]" /> Mark unknown_confirmed
                      </RetroButton>
                    </div>
                  </div>
                </div>
              );
            })}
          </RetroWindow>
        )}

        {/* Unassigned Voice Cluster Queue */}
        {unassignedVoices.length > 0 && (
          <RetroWindow
            title={`Unassigned Speaker Voiceprints (${unassignedVoices.length} pending)`}
            icon={<Mic className="w-4 h-4 text-white" />}
            titleBarVariant="purple"
            bodyClassName="bg-[#FFFDF5] space-y-2.5"
          >
            {unassignedVoices.map((v) => {
              const sampleUtts = col.utterances.filter((u) => u.voice_id === v._id);
              return (
                <div
                  key={v._id}
                  className="border border-[#7136B8] bg-[#F3F0E8] p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 max-w-2xl">
                    <p className="font-mono text-xs font-bold text-[#18254A]">
                      {v._id} • ECAPA Centroid ({v.centroid.length}D)
                    </p>
                    {sampleUtts.map((u) => (
                      <p key={u._id} className="text-xs text-[#242424] font-mono">
                        [{u.evidence_id} {u.start.toFixed(1)}s–{u.end.toFixed(1)}s] &ldquo;{u.text}
                        &rdquo;
                      </p>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selected && (
                      <RetroButton
                        variant="primary"
                        size="sm"
                        onClick={() => void handleVoiceResolve(v._id, 'assign_existing')}
                      >
                        Assign to {selected._id}
                      </RetroButton>
                    )}
                    <RetroButton
                      variant="default"
                      size="sm"
                      onClick={() => void handleVoiceResolve(v._id, 'unknown_confirmed')}
                    >
                      Mark unknown_confirmed
                    </RetroButton>
                  </div>
                </div>
              );
            })}
          </RetroWindow>
        )}

        {feedback && (
          <div
            role={feedbackIsError ? 'alert' : 'status'}
            className={`px-3 py-2 border text-xs font-mono ${
              feedbackIsError
                ? 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                : 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
            }`}
          >
            {feedback}
          </div>
        )}

        {/* Persons List + Dossier */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-3">
            {filteredPersons.map((p) => {
              const isSelected = selected && p._id === selected._id;
              return (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => setSelectedPersonId(p._id)}
                  className={`w-full text-left bg-[#FFFDF5] p-3.5 border-2 transition-all ${
                    isSelected
                      ? 'border-[#C9382B] shadow-[4px_4px_0_#18254A]'
                      : 'border-[#868682] hover:border-[#18254A]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 border border-[#18254A] shrink-0 bg-[#18254A] flex items-center justify-center">
                      <span className="font-serif font-bold text-lg text-[#FFFDF5]">
                        {p._id}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="px-1.5 py-0.5 bg-[#EAE3D2] border border-[#868682] font-mono text-[10px] uppercase">
                          {p.role}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 font-mono text-[10px] uppercase border ${
                            p.status === 'identified'
                              ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                              : p.status === 'unknown_confirmed'
                              ? 'bg-[#FFF8C5] border-[#D4B85A] text-[#18254A]'
                              : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B] font-bold'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <h3 className="font-serif font-bold text-base text-[#18254A] truncate mt-1">
                        {p.name}
                      </h3>
                      <p className="font-mono text-[11px] text-[#555551] truncate">
                        Phones: {(p.phones || []).join(', ') || 'None'}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            {selected ? (
              <RetroWindow
                title={`Person Dossier — ${selected._id}: ${selected.name}`}
                icon={<DetectiveMagnifier size={16} />}
                titleBarVariant={selected.status === 'unidentified' ? 'crimson' : 'navy'}
                statusText={`Role: ${selected.role.toUpperCase()} • Status: ${selected.status}`}
                bodyClassName="bg-[#FFFDF5] space-y-5"
              >
                {/* Role & Status Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F3F0E8] p-3 border border-[#C6C6C2]">
                  <div>
                    <label className="block font-mono text-[10px] font-bold uppercase text-[#555551] mb-1">
                      role
                    </label>
                    <select
                      value={selected.role}
                      onChange={(e) =>
                        void handleUpdateRoleOrStatus(e.target.value as PersonRole, selected.status)
                      }
                      className="w-full win95-inset px-2 py-1 text-xs font-mono bg-[#FFFDF5]"
                    >
                      <option value="suspect">suspect</option>
                      <option value="victim">victim</option>
                      <option value="witness">witness</option>
                      <option value="unknown">unknown</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] font-bold uppercase text-[#555551] mb-1">
                      status
                    </label>
                    <select
                      value={selected.status}
                      onChange={(e) =>
                        void handleUpdateRoleOrStatus(selected.role, e.target.value as PersonStatus)
                      }
                      className="w-full win95-inset px-2 py-1 text-xs font-mono bg-[#FFFDF5]"
                    >
                      <option value="identified">identified</option>
                      <option value="unidentified">unidentified</option>
                      <option value="unknown_confirmed">unknown_confirmed</option>
                    </select>
                  </div>
                </div>

                {/* Aliases & Normalized Tokens */}
                <div className="win95-inset p-3 bg-[#F3F0E8] space-y-2">
                  <p className="font-mono text-[11px] font-bold text-[#18254A] uppercase">
                    aliases &amp; aliases_norm
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(selected.aliases || []).map((al, i) => (
                      <span
                        key={al}
                        className="px-2 py-0.5 bg-[#FFFDF5] border border-[#868682] font-mono text-[11px]"
                      >
                        {al}{' '}
                        <span className="text-[#555551]">
                          ({selected.aliases_norm?.[i] || al.toLowerCase()})
                        </span>
                      </span>
                    ))}
                  </div>
                  <form onSubmit={handleAddAlias} className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={aliasInput}
                      onChange={(e) => setAliasInput(e.target.value)}
                      placeholder="Add alias..."
                      className="flex-1 win95-inset px-2.5 py-1 text-xs bg-[#FFFDF5]"
                    />
                    <RetroButton type="submit" variant="paper" size="sm">
                      <Plus className="w-3.5 h-3.5" /> Add Alias
                    </RetroButton>
                  </form>
                </div>

                {/* Phones & Digital Identifiers */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="win95-inset p-3 bg-[#F3F0E8] space-y-2">
                    <p className="font-mono text-[11px] font-bold text-[#18254A] flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" /> PHONES INDEX ({personPhones.length})
                    </p>
                    <div className="space-y-1">
                      {personPhones.map((ph) => (
                        <div
                          key={ph._id}
                          className="bg-[#FFFDF5] border border-[#C6C6C2] px-2 py-1 font-mono text-xs"
                        >
                          {ph._id}
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handleAddPhone} className="flex gap-1.5 pt-1">
                      <input
                        type="text"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+91..."
                        className="flex-1 win95-inset px-2 py-1 text-xs font-mono bg-[#FFFDF5]"
                      />
                      <RetroButton type="submit" variant="paper" size="sm">
                        Link
                      </RetroButton>
                    </form>
                  </div>

                  <div className="win95-inset p-3 bg-[#F3F0E8] space-y-2">
                    <p className="font-mono text-[11px] font-bold text-[#18254A] flex items-center gap-1">
                      <AtSign className="w-3.5 h-3.5" /> IDENTIFIERS ({personIdentifiers.length})
                    </p>
                    <div className="space-y-1">
                      {personIdentifiers.map((id) => (
                        <div
                          key={id._id}
                          className="bg-[#FFFDF5] border border-[#C6C6C2] px-2 py-1 font-mono text-xs flex justify-between"
                        >
                          <span className="truncate">{id._id}</span>
                          <span className="text-[10px] uppercase text-[#243F88]">{id.type}</span>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handleAddIdentifier} className="flex gap-1.5 pt-1">
                      <select
                        value={identType}
                        onChange={(e) => setIdentType(e.target.value as IdentifierType)}
                        className="win95-inset px-1.5 py-1 text-[11px] font-mono bg-[#FFFDF5]"
                      >
                        <option value="email">email</option>
                        <option value="handle">handle</option>
                        <option value="ip">ip</option>
                        <option value="domain">domain</option>
                        <option value="device">device</option>
                      </select>
                      <input
                        type="text"
                        value={identValue}
                        onChange={(e) => setIdentValue(e.target.value)}
                        placeholder="value..."
                        className="flex-1 min-w-0 win95-inset px-2 py-1 text-xs font-mono bg-[#FFFDF5]"
                      />
                      <RetroButton type="submit" variant="paper" size="sm">
                        Add
                      </RetroButton>
                    </form>
                  </div>
                </div>

                {/* Linked Biometrics & Financial Accounts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="win95-inset p-3 bg-[#F3F0E8] space-y-2">
                    <p className="font-mono text-[11px] font-bold text-[#18254A] flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" /> FACES ({personFaces.length}) &amp; VOICES (
                      {personVoices.length})
                    </p>
                    {personFaces.map((f) => (
                      <div key={f._id} className="bg-[#FFFDF5] p-2 border border-[#C6C6C2] font-mono text-[11px]">
                        <strong>{f._id}</strong> • box [{f.box.join(', ')}]
                      </div>
                    ))}
                    {personUtterances.map((u) => (
                      <div key={u._id} className="bg-[#FFFDF5] p-2 border border-[#C6C6C2] font-mono text-[11px]">
                        <strong>{u.voice_id}</strong> ({u.evidence_id}): &ldquo;{u.text}&rdquo;
                      </div>
                    ))}
                  </div>

                  <div className="win95-inset p-3 bg-[#F3F0E8] space-y-2">
                    <p className="font-mono text-[11px] font-bold text-[#18254A] flex items-center gap-1">
                      <Landmark className="w-3.5 h-3.5" /> FINANCIAL ACCOUNTS ({personAccounts.length})
                    </p>
                    {personAccounts.length === 0 ? (
                      <p className="font-mono text-xs text-[#555551]">No linked accounts.</p>
                    ) : (
                      personAccounts.map((acc) => (
                        <div key={acc._id} className="bg-[#FFFDF5] p-2 border border-[#C6C6C2] font-mono text-xs">
                          <span className="font-bold text-[#C9382B]">{acc._id}</span>
                          <p className="text-[10px] text-[#555551]">
                            {acc.type.toUpperCase()} • Holder: {acc.holder_name}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </RetroWindow>
            ) : (
              <RetroWindow title="No Person Selected" bodyClassName="bg-[#FFFDF5] font-mono text-xs">
                No persons registered in this case database yet.
              </RetroWindow>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};
