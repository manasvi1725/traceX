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

export const UserMyEvidencePage: React.FC = () => {
  const { evidence } = useData();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EvidenceCategory>('all');
  const [selected, setSelected] = useState<EvidenceItem | null>(null);

  const filtered = useMemo(() => {
    return evidence.filter((item) => {
      const matchCat = categoryFilter === 'all' || item.category === categoryFilter;
      const q = query.trim().toLowerCase();
      const matchQ =
        !q ||
        item.fileName.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [evidence, query, categoryFilter]);

  const iconFor = (cat: EvidenceCategory) => {
    switch (cat) {
      case 'audio':
        return <PixelCassetteIcon size={18} />;
      case 'image':
        return <PixelJpegIcon size={18} />;
      case 'video':
        return <PixelMovieIcon size={18} />;
      case 'call_log':
      case 'chat':
        return <PixelPhoneIcon size={18} />;
      default:
        return <PixelNotepadIcon size={18} />;
    }
  };

  return (
    <DashboardLayout
      title="My Evidence Archive"
      subtitle="File-manager view of uploaded digital files and extracted leads"
    >
      <RetroWindow
        title="Archive Explorer — C:\TRACEX\EVIDENCE"
        icon={<PixelFolderIcon size={16} />}
        showMenuBar
        menuItems={['File', 'Edit', 'Filter', 'Help']}
        statusText={`${filtered.length} item(s) displayed`}
        bodyClassName="bg-[#FFFDF5] space-y-4"
      >
        {/* Search & Filter Toolbar */}
        <div className="flex flex-col md:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#555551] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by Evidence ID, filename, or notes..."
              className="w-full win95-inset pl-8 pr-3 py-1.5 text-xs font-mono bg-[#FFFDF5] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'audio', 'image', 'video', 'call_log', 'chat', 'document'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 text-[11px] font-mono uppercase border ${
                    categoryFilter === cat
                      ? 'bg-[#18254A] text-white border-[#18254A]'
                      : 'bg-[#E2E2DE] text-[#242424] border-[#868682] hover:bg-[#FFFDF5]'
                  }`}
                >
                  {cat.replace('_', ' ')}
                </button>
              )
            )}
          </div>
        </div>

        {/* File Manager Table */}
        {filtered.length === 0 ? (
          <div className="win95-inset p-8 text-center text-xs font-mono text-[#555551]">
            No evidence files match your search filter.
          </div>
        ) : (
          <div className="win95-inset overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#18254A] text-[#FFFDF5] font-mono">
                  <th className="p-2.5">Evidence ID</th>
                  <th className="p-2.5">File Name</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Upload Date</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C6C6C2]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F3F0E8]">
                    <td className="p-2.5 font-mono font-bold text-[#18254A]">{item.id}</td>
                    <td className="p-2.5">
                      <div className="flex items-center gap-2">
                        {iconFor(item.category)}
                        <span className="font-mono font-semibold">{item.fileName}</span>
                      </div>
                    </td>
                    <td className="p-2.5 font-mono uppercase text-[#555551]">
                      {item.category.replace('_', ' ')}
                    </td>
                    <td className="p-2.5 font-mono text-[#555551]">{item.uploadDate}</td>
                    <td className="p-2.5">
                      <span
                        className={`px-2 py-0.5 font-mono text-[10px] uppercase border ${
                          item.status === 'processed'
                            ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                            : item.status === 'flagged'
                            ? 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                            : 'bg-[#FFF8C5] border-[#D4B85A] text-[#242424]'
                        }`}
                      >
                        {item.status}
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

      <EvidenceAnalysisModal item={selected} onClose={() => setSelected(null)} />
    </DashboardLayout>
  );
};
