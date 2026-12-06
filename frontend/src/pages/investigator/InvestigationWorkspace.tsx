import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Save } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import {
  DetectiveMagnifier,
  PixelFloppyIcon,
  PixelFolderIcon,
  PixelNotepadIcon,
  RedPushpin,
} from '@/components/retro/PixelIcons';
import { EvidenceAnalysisModal } from '@/components/evidence/EvidenceAnalysisModal';
import { useData } from '@/context/DataContext';
import { CaseType, EvidenceDoc } from '@/types/tracex';

export const InvestigationWorkspace: React.FC = () => {
  const { caseId } = useParams<{ caseId: string }>();
  const { caseRecords, setActiveCaseId, updateCaseContext, activities } = useData();
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceDoc | null>(null);

  const currentCase = caseRecords.find((c) => c.id === caseId) || caseRecords[0];
  const ctx = currentCase.collections.case;

  useEffect(() => {
    if (currentCase.id) {
      setActiveCaseId(currentCase.id);
    }
  }, [currentCase.id, setActiveCaseId]);

  const [caseType, setCaseType] = useState<CaseType>(ctx.case_type);
  const [threshold, setThreshold] = useState<string>(
    ctx.amount_threshold !== undefined ? String(ctx.amount_threshold) : ''
  );
  const [summary, setSummary] = useState<string>(ctx.case_summary || '');
  const [savedNotice, setSavedNotice] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);

  useEffect(() => {
    setCaseType(ctx.case_type);
    setThreshold(ctx.amount_threshold !== undefined ? String(ctx.amount_threshold) : '');
    setSummary(ctx.case_summary || '');
  }, [ctx]);

  const handleSaveContext = async (e: React.FormEvent) => {
    e.preventDefault();
    setContextError(null);
    try {
      await updateCaseContext(currentCase.id, {
        case_type: caseType,
        amount_threshold: threshold ? Number(threshold) : undefined,
        case_summary: summary,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setSavedNotice(false);
      setContextError(err instanceof Error ? err.message : 'Case context could not be saved.');
    }
  };

  const caseEvidence = currentCase.collections.evidence;
  const casePersons = currentCase.collections.persons;
  const caseActivities = activities.filter((a) => !a.caseId || a.caseId === currentCase.id);

  return (
    <DashboardLayout
      title={`${currentCase.caseCode}: ${currentCase.name}`}
      subtitle={`DB: ${currentCase.dbName} • Lead: ${currentCase.leadInvestigator}`}
    >
      <div className="space-y-6">
        {/* Manila Case-File Header */}
        <div className="bg-[#EAD7A4] border-2 border-[#8A6D3B] p-5 shadow-polaroid relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 bg-[#C9382B] text-white font-mono text-xs font-bold">
                  {currentCase.caseCode}
                </span>
                <span className="px-2.5 py-0.5 bg-[#18254A] text-white font-mono text-xs uppercase">
                  case_type: {ctx.case_type}
                </span>
                <span className="px-2.5 py-0.5 bg-[#FFFDF5] border border-[#8A6D3B] font-mono text-xs text-[#18254A]">
                  db: {currentCase.dbName}
                </span>
              </div>
              <h2 className="font-serif font-extrabold text-2xl text-[#18254A]">
                {currentCase.name}
              </h2>
              <p className="font-mono text-xs text-[#242424]">
                Critical Window: <strong>{ctx.incident_start}</strong> →{' '}
                <strong>{ctx.incident_end}</strong>
                {ctx.amount_threshold !== undefined && (
                  <>
                    {' '}
                    • Anomaly Threshold: <strong>₹{ctx.amount_threshold.toLocaleString()}</strong>
                  </>
                )}
              </p>
              <div className="bg-[#FFFDF5] border border-[#8A6D3B] p-3 text-xs text-[#242424] leading-relaxed">
                <span className="font-mono text-[10px] font-bold uppercase text-[#243F88] block mb-1">
                  case_summary (Lead Analyst LLM Synthesis)
                </span>
                {ctx.case_summary || 'No global synthesis recorded yet.'}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link to="/investigator/upload">
                <RetroButton variant="danger" size="sm">
                  <PixelFloppyIcon size={14} /> Add Evidence
                </RetroButton>
              </Link>
              <Link to="/investigator/ledger">
                <RetroButton variant="paper" size="sm">
                  Financial Ledger ({currentCase.collections.transactions.length})
                </RetroButton>
              </Link>
              <Link to="/investigator/knowledge-graph">
                <RetroButton variant="primary" size="sm">
                  Knowledge Graph ({currentCase.collections.nodes.length}) →
                </RetroButton>
              </Link>
            </div>
          </div>
        </div>

        {/* Context Parameters Editor + Evidence + Persons */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <RetroWindow
              title={`Evidence Registry (${caseEvidence.length}) — Chain of Custody`}
              icon={<PixelFolderIcon size={16} />}
              bodyClassName="bg-[#FFFDF5] space-y-2.5"
            >
              {caseEvidence.length === 0 ? (
                <p className="text-xs font-mono text-[#555551] py-4 text-center">
                  No evidence files registered yet.
                </p>
              ) : (
                caseEvidence.map((item) => {
                  const meta = currentCase.evidenceMeta[item._id];
                  return (
                    <div
                      key={item._id}
                      className="border border-[#868682] bg-[#F3F0E8] p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-1.5 py-0.5 bg-[#18254A] text-white font-mono text-[10px] font-bold">
                            {item._id}
                          </span>
                          <span className="font-mono text-xs font-bold text-[#18254A] truncate">
                            {item.orig_name}
                          </span>
                          <span className="px-1.5 py-0.5 bg-[#EAE3D2] border border-[#868682] font-mono text-[10px] uppercase">
                            {item.kind}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 font-mono text-[10px] uppercase border ${
                              item.stage === 'understood'
                                ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                                : item.stage === 'perceived'
                                ? 'bg-[#FFF8C5] border-[#D4B85A] text-[#18254A]'
                                : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                            }`}
                          >
                            stage: {item.stage}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-[#555551] mt-1 truncate">
                          sha256: {item.sha256.slice(0, 20)}... • {meta?.description || ''}
                        </p>
                      </div>
                      <RetroButton
                        variant="paper"
                        size="sm"
                        onClick={() => setSelectedEvidence(item)}
                      >
                        Inspect
                      </RetroButton>
                    </div>
                  );
                })
              )}
            </RetroWindow>

            {/* Case Context Editor */}
            <RetroWindow
              title='Update Global Parameters (case._id = "context")'
              icon={<PixelNotepadIcon size={16} />}
              bodyClassName="bg-[#FFFDF5]"
            >
              <form onSubmit={handleSaveContext} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                      case_type
                    </label>
                    <select
                      value={caseType}
                      onChange={(e) => setCaseType(e.target.value as CaseType)}
                      className="w-full win95-inset px-2.5 py-1.5 text-xs font-mono bg-[#FFFDF5]"
                    >
                      <option value="general">general</option>
                      <option value="fraud_scam">fraud_scam</option>
                      <option value="violent_crime">violent_crime</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                      amount_threshold
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                      className="w-full win95-inset px-2.5 py-1.5 text-xs font-mono bg-[#FFFDF5]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                    case_summary
                  </label>
                  <textarea
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    className="w-full win95-inset px-2.5 py-1.5 text-xs bg-[#FFFDF5]"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {savedNotice ? (
                    <span className="font-mono text-xs text-[#2A4D3E]">
                      Saved to case context.
                    </span>
                  ) : (
                    <span
                      role={contextError ? 'alert' : undefined}
                      className={contextError ? 'font-mono text-xs text-[#C9382B]' : undefined}
                    >
                      {contextError || ''}
                    </span>
                  )}
                  <RetroButton type="submit" variant="primary" size="sm">
                    <Save className="w-3.5 h-3.5" /> Save Context
                  </RetroButton>
                </div>
              </form>
            </RetroWindow>
          </div>

          <div className="space-y-5">
            {/* Knowledge Graph Preview Card */}
            <RetroWindow
              title="Knowledge Graph Summary"
              icon={<DetectiveMagnifier size={16} />}
              titleBarVariant="crimson"
              bodyClassName="bg-[#FFFDF5] space-y-3"
            >
              <div className="paper-texture border border-[#18254A] p-4 relative flex flex-col items-center justify-center text-center">
                <RedPushpin size={20} className="mb-1" />
                <p className="font-mono text-xs font-bold text-[#18254A]">
                  {currentCase.collections.nodes.length} Nodes • {currentCase.collections.edges.length} Edges
                </p>
                <p className="text-[11px] text-[#555551] mt-1">
                  {currentCase.collections.edges.filter((e) => e.verdict === 'supported').length}{' '}
                  supported •{' '}
                  {currentCase.collections.edges.filter((e) => e.verdict !== 'supported').length}{' '}
                  weak/contradicted
                </p>
              </div>
              <Link to="/investigator/knowledge-graph" className="block">
                <RetroButton variant="primary" size="sm" className="w-full">
                  Inspect Full Graph →
                </RetroButton>
              </Link>
            </RetroWindow>

            {/* Persons Directory Summary */}
            <RetroWindow
              title={`Persons Directory (${casePersons.length})`}
              icon={<PixelNotepadIcon size={16} />}
              bodyClassName="bg-[#FFFDF5] space-y-2"
            >
              {casePersons.map((p) => (
                <div
                  key={p._id}
                  className="p-2 border border-[#C6C6C2] bg-[#F3F0E8] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-[#18254A]">
                      {p._id}: {p.name}
                    </p>
                    <p className="font-mono text-[10px] text-[#555551]">
                      {p.role.toUpperCase()} • {p.status}
                    </p>
                  </div>
                  <Link
                    to="/investigator/suspects"
                    className="font-mono text-[11px] text-[#C9382B] underline"
                  >
                    Dossier
                  </Link>
                </div>
              ))}
            </RetroWindow>

            {/* Activity Feed */}
            <RetroWindow
              title="Database Activity Log"
              icon={<PixelNotepadIcon size={16} />}
              bodyClassName="bg-[#FFFDF5] space-y-2"
            >
              {caseActivities.slice(0, 5).map((act) => (
                <div key={act.id} className="text-xs border-l-2 border-[#18254A] pl-2">
                  <p className="font-mono text-[10px] text-[#555551]">{act.timestamp}</p>
                  <p className="text-[#242424]">
                    <strong>{act.actor}</strong> {act.action}{' '}
                    <span className="font-mono text-[#C9382B]">{act.target}</span>
                  </p>
                </div>
              ))}
            </RetroWindow>
          </div>
        </div>
      </div>

      <EvidenceAnalysisModal
        item={selectedEvidence}
        caseRecord={currentCase}
        onClose={() => setSelectedEvidence(null)}
      />
    </DashboardLayout>
  );
};
