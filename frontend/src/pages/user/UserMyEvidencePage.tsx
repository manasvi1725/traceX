import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import {
  PixelCassetteIcon,
  PixelFolderIcon,
  PixelJpegIcon,
  PixelMovieIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
} from '@/components/retro/PixelIcons';
import { EvidenceAnalysisModal } from '@/components/evidence/EvidenceAnalysisModal';
import { useData } from '@/context/DataContext';
import { EvidenceDoc, EvidenceKind, SCHEMA_EVIDENCE_KINDS } from '@/types/tracex';

export const UserMyEvidencePage: React.FC = () => {
  const { activeCase } = useData();
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | EvidenceKind>('all');
  const [selected, setSelected] = useState<EvidenceDoc | null>(null);

  const evidence = activeCase.collections.evidence;

  const filtered = useMemo(() => {
    return evidence.filter((item) => {
      const meta = activeCase.evidenceMeta[item._id];
      const matchKind = kindFilter === 'all' || item.kind === kindFilter;
      const q = query.trim().toLowerCase();
      const matchQ =
        !q ||
        item.orig_name.toLowerCase().includes(q) ||
        item._id.toLowerCase().includes(q) ||
        item.sha256.toLowerCase().includes(q) ||
        (meta?.description || '').toLowerCase().includes(q);
      return matchKind && matchQ;
    });
  }, [evidence, activeCase.evidenceMeta, query, kindFilter]);

  const iconFor = (kind: EvidenceKind) => {
    switch (kind) {
      case 'audio':
        return <PixelCassetteIcon size={18} />;
      case 'image':
        return <PixelJpegIcon size={18} />;
      case 'video':
        return <PixelMovieIcon size={18} />;
      case 'calllog':
      case 'chat':
        return <PixelPhoneIcon size={18} />;
      default:
        return <PixelNotepadIcon size={18} />;
    }
  };

  return (
    <DashboardLayout
      title="My Evidence Archive"
      subtitle="File-manager view of registered evidence files, SHA-256 hashes, and pipeline stages"
    >
      <RetroWindow
        title={`Archive Explorer — ${activeCase.caseCode}`}
        icon={<PixelFolderIcon size={16} />}
        showMenuBar
        menuItems={['File', 'Kind', 'Stage', 'Help']}
        statusText={`${filtered.length} item(s) displayed`}
        bodyClassName="bg-[#FFFDF5] space-y-4"
      >
        <div className="flex flex-col md:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#555551] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by E# ID, orig_name, or sha256..."
              className="w-full win95-inset pl-8 pr-3 py-1.5 text-xs font-mono bg-[#FFFDF5] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', ...SCHEMA_EVIDENCE_KINDS] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`px-2.5 py-1 text-[11px] font-mono uppercase border ${
                  kindFilter === k
                    ? 'bg-[#18254A] text-white border-[#18254A]'
                    : 'bg-[#E2E2DE] text-[#242424] border-[#868682] hover:bg-[#FFFDF5]'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="win95-inset p-8 text-center text-xs font-mono text-[#555551]">
            No evidence files match your search filter.
          </div>
        ) : (
          <div className="win95-inset overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#18254A] text-[#FFFDF5] font-mono">
                  <th className="p-2.5">ID</th>
                  <th className="p-2.5">orig_name</th>
                  <th className="p-2.5">kind</th>
                  <th className="p-2.5">sha256</th>
                  <th className="p-2.5">stage</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C6C6C2]">
                {filtered.map((item) => (
                  <tr key={item._id} className="hover:bg-[#F3F0E8]">
                    <td className="p-2.5 font-mono font-bold text-[#18254A]">{item._id}</td>
                    <td className="p-2.5">
                      <div className="flex items-center gap-2">
                        {iconFor(item.kind)}
                        <span className="font-mono font-semibold">{item.orig_name}</span>
                      </div>
                    </td>
                    <td className="p-2.5 font-mono uppercase text-[#555551]">{item.kind}</td>
                    <td className="p-2.5 font-mono text-[10px] text-[#555551]">
                      {item.sha256.slice(0, 16)}...
                    </td>
                    <td className="p-2.5">
                      <span
                        className={`px-2 py-0.5 font-mono text-[10px] uppercase border ${
                          item.stage === 'understood'
                            ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                            : item.stage === 'perceived'
                            ? 'bg-[#FFF8C5] border-[#D4B85A] text-[#18254A]'
                            : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                        }`}
                      >
                        {item.stage}
                      </span>
                    </td>
                    <td className="p-2.5 text-right">
                      <RetroButton
                        variant="default"
                        size="sm"
                        onClick={() => setSelected(item)}
                      >
                        View Analysis
                      </RetroButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </RetroWindow>

      <EvidenceAnalysisModal
        item={selected}
        caseRecord={activeCase}
        onClose={() => setSelected(null)}
      />
    </DashboardLayout>
  );
};
