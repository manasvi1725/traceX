import React, { useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelNotepadIcon } from '@/components/retro/PixelIcons';
import { EvidenceAnalysisModal } from '@/components/evidence/EvidenceAnalysisModal';
import { useData } from '@/context/DataContext';
import { EvidenceItem } from '@/types/tracex';

export const UserHistoryPage: React.FC = () => {
  const { evidence } = useData();
  const [selected, setSelected] = useState<EvidenceItem | null>(null);

  return (
    <DashboardLayout
      title="Analysis History"
      subtitle="Chronological log of processed and staged evidence inspections"
    >
      <RetroWindow
        title="Processing Ledger — History"
        icon={<PixelNotepadIcon size={16} />}
        bodyClassName="bg-[#FFFDF5] space-y-3"
      >
        {evidence.map((item) => (
          <div
            key={item.id}
            className="border border-[#868682] bg-[#F3F0E8] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="px-1.5 py-0.5 bg-[#18254A] text-white font-bold">{item.id}</span>
                <span className="font-bold text-[#18254A]">{item.fileName}</span>
                <span className="text-[#555551]">• {item.uploadDate}</span>
              </div>
              <p className="text-xs text-[#242424] mt-1">
                {item.extractedEntities.length} candidate entities indexed • Status:{' '}
                <strong className="uppercase">{item.status}</strong>
              </p>
            </div>
            <RetroButton variant="paper" size="sm" onClick={() => setSelected(item)}>
              Inspect Output
            </RetroButton>
          </div>
        ))}
      </RetroWindow>

      <EvidenceAnalysisModal item={selected} onClose={() => setSelected(null)} />
    </DashboardLayout>
  );
};
