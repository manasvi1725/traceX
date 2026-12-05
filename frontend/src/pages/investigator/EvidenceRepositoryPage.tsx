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
import { EvidenceDoc, EvidenceKind, PipelineStage } from '@/types/tracex';

const TABS: Array<{ key: 'all' | EvidenceKind; label: string }> = [
  { key: 'all', label: 'All Evidence' },
  { key: 'image', label: 'image' },
  { key: 'video', label: 'video' },
  { key: 'transactions', label: 'transactions' },
  { key: 'calllog', label: 'calllog' },
  { key: 'chat', label: 'chat' },
  { key: 'audio', label: 'audio' },
];

export const EvidenceRepositoryPage: React.FC = () => {
  const { activeCase } = useData();
  const [activeTab, setActiveTab] = useState<'all' | EvidenceKind>('all');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | PipelineStage>('all');
  const [sortOrder, setSortOrder] = useState<'id' | 'name'>('id');
  const [selected, setSelected] = useState<EvidenceDoc | null>(null);

  const evidenceList = activeCase.collections.evidence;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = evidenceList.filter((item) => {
      const meta = activeCase.evidenceMeta[item._id];
      const matchTab = activeTab === 'all' || item.kind === activeTab;
      const matchStage = stageFilter === 'all' || item.stage === stageFilter;
      const matchQ =
        !q ||
        item._id.toLowerCase().includes(q) ||
        item.orig_name.toLowerCase().includes(q) ||
        item.sha256.toLowerCase().includes(q) ||
        (meta?.source || '').toLowerCase().includes(q) ||
        (meta?.description || '').toLowerCase().includes(q);
      return matchTab && matchStage && matchQ;
    });

    if (sortOrder === 'name') {
      return [...list].sort((a, b) => a.orig_name.localeCompare(b.orig_name));
    }
    return [...list].sort((a, b) => a._id.localeCompare(b._id));
  }, [evidenceList, activeCase.evidenceMeta, activeTab, search, stageFilter, sortOrder]);

  const iconFor = (kind: EvidenceKind) => {
    switch (kind) {
      case 'audio':
        return <PixelCassetteIcon size={20} />;
      case 'image':
        return <PixelJpegIcon size={20} />;
      case 'video':
        return <PixelMovieIcon size={20} />;
      case 'calllog':
      case 'chat':
        return <PixelPhoneIcon size={20} />;
      default:
        return <PixelNotepadIcon size={20} />;
    }
  };

  return (
    <DashboardLayout
      title="Centralized Evidence Repository"
      subtitle={`DB: ${activeCase.dbName} — Chain of custody, SHA-256 hashes & pipeline stages`}
    >
      <RetroWindow
        title={`Evidence Manager — ${activeCase.caseCode}`}
        icon={<PixelFolderIcon size={16} />}
        showMenuBar
        menuItems={['File', 'Kind', 'Stage', 'SHA-256']}
        statusText={`${filtered.length} evidence document(s) matched`}
        bodyClassName="bg-[#FFFDF5] space-y-4"
      >
        {/* Kind Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b-2 border-[#18254A] pb-3">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-3 py-1.5 font-mono text-xs font-semibold border transition-colors ${
                activeTab === t.key
                  ? 'bg-[#18254A] text-[#FFFDF5] border-[#18254A]'
                  : 'bg-[#E2E2DE] text-[#242424] border-[#868682] hover:bg-[#F3F0E8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Search, Stage Filter, Sort */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-[#555551] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search E# ID, orig_name, sha256, or notes..."
              className="w-full win95-inset pl-8 pr-3 py-1.5 text-xs font-mono bg-[#FFFDF5]"
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'all' | PipelineStage)}
            className="win95-inset px-2.5 py-1.5 text-xs font-mono bg-[#FFFDF5]"
          >
            <option value="all">All Stages</option>
            <option value="registered">registered</option>
            <option value="perceived">perceived</option>
            <option value="understood">understood</option>
          </select>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'id' | 'name')}
            className="win95-inset px-2.5 py-1.5 text-xs font-mono bg-[#FFFDF5]"
          >
            <option value="id">Sort: Evidence ID (E#)</option>
            <option value="name">Sort: File Name</option>
          </select>
        </div>

        {/* Evidence Cards Grid */}
        {filtered.length === 0 ? (
          <div className="win95-inset p-8 text-center font-mono text-xs text-[#555551]">
            No evidence files match the selected filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((item) => {
              const meta = activeCase.evidenceMeta[item._id];
              return (
                <div
                  key={item._id}
                  className="bg-[#F3F0E8] border-2 border-[#18254A] p-4 flex flex-col justify-between shadow-[3px_3px_0_#C6C6C2]"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="win95-panel p-1.5 shrink-0">{iconFor(item.kind)}</div>
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] font-bold text-[#C9382B]">
                            {item._id} • {item.kind}
                          </span>
                          <h3 className="font-mono text-xs font-bold text-[#18254A] truncate">
                            {item.orig_name}
                          </h3>
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 font-mono text-[10px] uppercase border shrink-0 ${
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

                    <p className="text-xs text-[#242424] line-clamp-2">
                      {meta?.description || `Physical evidence ${item._id} (${item.kind})`}
                    </p>

                    <div className="font-mono text-[10px] text-[#555551] space-y-0.5">
                      <p>Source: {meta?.source || 'Pipeline Upload'}</p>
                      <p className="truncate">SHA-256: {item.sha256.slice(0, 24)}...</p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#C6C6C2] flex justify-end">
                    <RetroButton variant="paper" size="sm" onClick={() => setSelected(item)}>
                      Inspect Details
                    </RetroButton>
                  </div>
                </div>
              );
            })}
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
