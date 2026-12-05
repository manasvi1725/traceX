import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
import { EvidenceItem } from '@/types/tracex';

export const InvestigationWorkspace: React.FC = () => {
  const { caseId } = useParams<{ caseId: string }>();
  const { cases, evidence, suspects, activities, graphNodes } = useData();
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);

  const currentCase = cases.find((c) => c.id === caseId) || cases[0];
  const caseEvidence = evidence.filter((e) => e.caseId === currentCase.id);
  const caseSuspects = suspects.filter((s) => currentCase.suspectIds.includes(s.id));
  const caseActivities = activities.filter((a) => !a.caseId || a.caseId === currentCase.id);
  const caseNodeCount = graphNodes.filter((n) => n.caseId === currentCase.id).length;

  return (
    <DashboardLayout
      title={`${currentCase.caseCode}: ${currentCase.name}`}
      subtitle={`Lead: ${currentCase.leadInvestigator} • ${currentCase.location}`}
    >
      <div className="space-y-6">
        {/* Manila Case-File Header */}
        <div className="bg-[#EAD7A4] border-2 border-[#8A6D3B] p-5 shadow-polaroid relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 bg-[#C9382B] text-white font-mono text-xs font-bold">
                  {currentCase.caseCode}
                </span>
                <span className="px-2.5 py-0.5 bg-[#18254A] text-white font-mono text-xs">
                  STATUS: {currentCase.status.toUpperCase()}
                </span>
                <span className="font-mono text-xs text-[#242424]">
                  Opened {currentCase.createdDate}
                </span>
              </div>
              <h2 className="font-serif font-extrabold text-2xl text-[#18254A]">
                {currentCase.name}
              </h2>
              <p className="text-sm text-[#242424] leading-relaxed">{currentCase.summary}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link to="/investigator/upload">
                <RetroButton variant="danger" size="sm">
                  <PixelFloppyIcon size={14} /> Add Evidence
                </RetroButton>
              </Link>
              <Link to="/investigator/knowledge-graph">
                <RetroButton variant="primary" size="sm">
                  Open Knowledge Graph →
                </RetroButton>
              </Link>
            </div>
          </div>
        </div>

        {/* Linked Suspects + Graph Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <RetroWindow
              title={`Evidence Files (${caseEvidence.length})`}
              icon={<PixelFolderIcon size={16} />}
              bodyClassName="bg-[#FFFDF5] space-y-2.5"
            >
              {caseEvidence.length === 0 ? (
                <p className="text-xs font-mono text-[#555551] py-4 text-center">
                  No evidence files attached yet. Use &ldquo;Add Evidence&rdquo; to upload.
                </p>
              ) : (
                caseEvidence.map((item) => (
                  <div
                    key={item.id}
                    className="border border-[#868682] bg-[#F3F0E8] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#18254A] truncate">
                        {item.id} • {item.fileName}
                      </p>
                      <p className="text-xs text-[#555551] truncate">{item.description}</p>
                    </div>
                    <RetroButton
                      variant="paper"
                      size="sm"
                      onClick={() => setSelectedEvidence(item)}
                    >
                      Inspect
                    </RetroButton>
                  </div>
                ))
              )}
            </RetroWindow>
          </div>

          <div className="space-y-5">
            {/* Knowledge Graph Preview Card */}
            <RetroWindow
              title="Knowledge Graph Preview"
              icon={<DetectiveMagnifier size={16} />}
              titleBarVariant="crimson"
              bodyClassName="bg-[#FFFDF5] space-y-3"
            >
              <div className="paper-texture border border-[#18254A] p-4 relative h-36 flex flex-col items-center justify-center text-center">
                <RedPushpin size={20} className="mb-1" />
                <p className="font-mono text-xs font-bold text-[#18254A]">
                  {caseNodeCount} Active Graph Nodes Mapped
                </p>
                <p className="text-[11px] text-[#555551] mt-1">
                  Interactive red-string entity &amp; evidence board
                </p>
              </div>
              <Link to="/investigator/knowledge-graph" className="block">
                <RetroButton variant="primary" size="sm" className="w-full">
                  Inspect Full Graph →
                </RetroButton>
              </Link>
            </RetroWindow>

            {/* Linked Suspects */}
            <RetroWindow
              title={`Linked Suspects (${caseSuspects.length})`}
              icon={<PixelNotepadIcon size={16} />}
              bodyClassName="bg-[#FFFDF5] space-y-2"
            >
              {caseSuspects.map((s) => (
                <div
                  key={s.id}
                  className="p-2 border border-[#C6C6C2] bg-[#F3F0E8] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-[#18254A]">{s.label}</p>
                    <p className="font-mono text-[10px] text-[#555551]">
                      {s.identityStatus.toUpperCase()} • {s.associatedEvidenceIds.length} files
                    </p>
                  </div>
                  <Link
                    to="/investigator/suspects"
                    className="font-mono text-[11px] text-[#C9382B] underline"
                  >
                    Profile
                  </Link>
                </div>
              ))}
            </RetroWindow>
          </div>
        </div>

        {/* Case Timeline */}
        <RetroWindow
          title="Investigation Activity Timeline"
          icon={<PixelNotepadIcon size={16} />}
          bodyClassName="bg-[#FFFDF5]"
        >
          <div className="space-y-2">
            {caseActivities.map((act) => (
              <div
                key={act.id}
                className="flex items-center justify-between text-xs border-b border-dashed border-[#C6C6C2] pb-2"
              >
                <span>
                  <strong className="font-mono text-[#18254A]">{act.actor}</strong> {act.action}{' '}
                  <span className="font-mono text-[#C9382B]">{act.target}</span>
                </span>
                <span className="font-mono text-[11px] text-[#555551]">{act.timestamp}</span>
              </div>
            ))}
          </div>
        </RetroWindow>
      </div>

      <EvidenceAnalysisModal item={selectedEvidence} onClose={() => setSelectedEvidence(null)} />
    </DashboardLayout>
  );
};
