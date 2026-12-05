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
import { EvidenceCategory, EvidenceItem } from '@/types/tracex';

const TABS: Array<{ key: 'all' | EvidenceCategory; label: string }> = [
  { key: 'all', label: 'All Evidence' },
  { key: 'audio', label: 'Audio' },
  { key: 'image', label: 'Images' },
  { key: 'video', label: 'Videos' },
  { key: 'document', label: 'Documents' },
  { key: 'call_log', label: 'Call Logs' },
  { key: 'chat', label: 'Messages' },
];

export const EvidenceRepositoryPage: React.FC = () => {
  const { evidence } = useData();
  const [activeTab, setActiveTab] = useState<'all' | EvidenceCategory>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'id'>('newest');
  const [selected, setSelected] = useState<EvidenceItem | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = evidence.filter((item) => {
      const matchTab = activeTab === 'all' || item.category === activeTab;
      const matchStatus = statusFilter === 'all' || item.status === statusFilter;
      const matchQ =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.extractedEntities.some((e) => e.value.toLowerCase().includes(q));
      return matchTab && matchStatus && matchQ;
    });

    if (sortOrder === 'id') {
      return [...list].sort((a, b) => a.id.localeCompare(b.id));
    }
    return [...list].sort((a, b) => b.uploadDate.localeCompare(a.uploadDate));
  }, [evidence, activeTab, search, statusFilter, sortOrder]);

  const iconFor = (cat: EvidenceCategory) => {
    switch (cat) {
      case 'audio':
        return <PixelCassetteIcon size={20} />;
      case 'image':
        return <PixelJpegIcon size={20} />;
      case 'video':
        return <PixelMovieIcon size={20} />;
      case 'call_log':
      case 'chat':
        return <PixelPhoneIcon size={20} />;
      default:
        return <PixelNotepadIcon size={20} />;
    }
  };

  return (
    <DashboardLayout
      title="Centralized Evidence Repository"
      subtitle="Search, filter, and inspect multi-format forensic evidence cards"
    >
      <RetroWindow
        title="Evidence Manager — C:\TRACEX\REPOSITORY"
        icon={<PixelFolderIcon size={16} />}
        showMenuBar
        menuItems={['File', 'Category', 'Sort', 'Audit']}
        statusText={`${filtered.length} evidence card(s) matched`}
        bodyClassName="bg-[#FFFDF5] space-y-4"
      >
        {/* Category Tabs */}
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

        {/* Search, Status Filter, Sort */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-[#555551] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, file name, source, or extracted entity..."
              className="w-full win95-inset pl-8 pr-3 py-1.5 text-xs font-mono bg-[#FFFDF5]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="win95-inset px-2.5 py-1.5 text-xs font-mono bg-[#FFFDF5]"
          >
            <option value="all">All Statuses</option>
            <option value="processed">Processed</option>
            <option value="flagged">Flagged</option>
            <option value="pending">Pending</option>
            <option value="unverified">Unverified</option>
          </select>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'newest' | 'id')}
            className="win95-inset px-2.5 py-1.5 text-xs font-mono bg-[#FFFDF5]"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="id">Sort: Evidence ID</option>
          </select>
        </div>

        {/* Evidence Cards Grid */}
        {filtered.length === 0 ? (
          <div className="win95-inset p-8 text-center font-mono text-xs text-[#555551]">
            No evidence cards match the selected filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="bg-[#F3F0E8] border-2 border-[#18254A] p-4 flex flex-col justify-between shadow-[3px_3px_0_#C6C6C2]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="win95-panel p-1.5 shrink-0">{iconFor(item.category)}</div>
                      <div className="min-w-0">
                        <span className="font-mono text-[11px] font-bold text-[#C9382B]">
                          {item.id}
                        </span>
                        <h3 className="font-mono text-xs font-bold text-[#18254A] truncate">
                          {item.fileName}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 font-mono text-[10px] uppercase border shrink-0 ${
                        item.status === 'processed'
                          ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                          : item.status === 'flagged'
                          ? 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                          : 'bg-[#FFF8C5] border-[#D4B85A] text-[#242424]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <p className="text-xs text-[#242424] line-clamp-2">{item.description}</p>

                  <div className="font-mono text-[10px] text-[#555551] space-y-0.5">
                    <p>Source: {item.source}</p>
                    <p>Uploaded: {item.uploadDate}</p>
                  </div>

                  {/* Extracted entities */}
                  <div className="flex flex-wrap gap-1 pt-1">
                    {item.extractedEntities.map((ent) => (
                      <span
                        key={ent.id}
                        className="px-1.5 py-0.5 bg-[#FFFDF5] border border-[#868682] font-mono text-[10px] text-[#18254A]"
                      >
                        {ent.value}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#C6C6C2] flex justify-end">
                  <RetroButton variant="paper" size="sm" onClick={() => setSelected(item)}>
                    View Details
                  </RetroButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </RetroWindow>

      <EvidenceAnalysisModal item={selected} onClose={() => setSelected(null)} />
    </DashboardLayout>
  );
};
