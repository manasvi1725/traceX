import React, { useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelNotepadIcon } from '@/components/retro/PixelIcons';
import { EvidenceAnalysisModal } from '@/components/evidence/EvidenceAnalysisModal';
import { useData } from '@/context/DataContext';
import { EvidenceDoc } from '@/types/tracex';

export const UserHistoryPage: React.FC = () => {
  const { activeCase } = useData();
  const [selected, setSelected] = useState<EvidenceDoc | null>(null);

  return (
    <DashboardLayout
      title="Analysis History"
      subtitle="Chronological log of registered, perceived, and understood evidence files"
    >
      <RetroWindow
        title={`Processing Ledger — ${activeCase.caseCode}`}
        icon={<PixelNotepadIcon size={16} />}
        bodyClassName="bg-[#FFFDF5] space-y-3"
      >
        {activeCase.collections.evidence.map((item) => {
          const meta = activeCase.evidenceMeta[item._id];
          return (
            <div
              key={item._id}
              className="border border-[#868682] bg-[#F3F0E8] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <span className="px-1.5 py-0.5 bg-[#18254A] text-white font-bold">
                    {item._id}
                  </span>
                  <span className="font-bold text-[#18254A]">{item.orig_name}</span>
                  <span className="text-[#555551]">• {meta?.uploadDate || item.kind}</span>
                </div>
                <p className="text-xs text-[#242424] mt-1 font-mono">
                  Kind: <strong>{item.kind}</strong> • Stage:{' '}
                  <strong className="uppercase">{item.stage}</strong> • sha256:{' '}
                  {item.sha256.slice(0, 14)}...
                </p>
              </div>
              <RetroButton variant="paper" size="sm" onClick={() => setSelected(item)}>
                Inspect Output
              </RetroButton>
            </div>
          );
        })}
      </RetroWindow>

      <EvidenceAnalysisModal
        item={selected}
        caseRecord={activeCase}
        onClose={() => setSelected(null)}
      />
    </DashboardLayout>
  );
};
