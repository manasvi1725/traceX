import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, XCircle, Share2 } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelPhoneIcon } from '@/components/retro/PixelIcons';
import { useData } from '@/context/DataContext';

export const CorrelationEnginePage: React.FC = () => {
  const { correlations, updateCorrelationStatus } = useData();
  const [originFilter, setOriginFilter] = useState<'all' | 'AI Suggested' | 'Investigator Confirmed'>('all');
  const [sortBy, setSortBy] = useState<'confidence' | 'status'>('confidence');

  const filtered = useMemo(() => {
    const list = correlations.filter(
      (c) => originFilter === 'all' || c.origin === originFilter
    );
    if (sortBy === 'confidence') {
      return [...list].sort((a, b) => b.confidence - a.confidence);
    }
    return [...list].sort((a, b) => a.status.localeCompare(b.status));
  }, [correlations, originFilter, sortBy]);

  return (
    <DashboardLayout
      title="Cross-Evidence Correlation Engine"
      subtitle="Detect shared phone numbers, recurring vehicles, locations, and overlapping timestamps"
    >
      <RetroWindow
        title="Correlation Matrix — Pattern & Entity Matcher"
        icon={<PixelPhoneIcon size={16} />}
        showMenuBar
        menuItems={['Engine', 'Filters', 'Verify', 'Graph']}
        statusText="AI-suggested links remain unverified until confirmed by an investigator"
        bodyClassName="bg-[#FFFDF5] space-y-4"
      >
        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C6C6C2] pb-3">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'AI Suggested', 'Investigator Confirmed'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setOriginFilter(f)}
                className={`px-3 py-1 font-mono text-xs border ${
                  originFilter === f
                    ? 'bg-[#18254A] text-white border-[#18254A]'
                    : 'bg-[#E2E2DE] text-[#242424] border-[#868682]'
                }`}
              >
                {f === 'all' ? 'All Correlations' : f}
              </button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'confidence' | 'status')}
            className="win95-inset px-2.5 py-1 text-xs font-mono bg-[#FFFDF5]"
          >
            <option value="confidence">Sort by Confidence (High → Low)</option>
            <option value="status">Sort by Verification Status</option>
          </select>
        </div>

        {/* Correlation Cards */}
        <div className="space-y-3">
          {filtered.map((cor) => (
            <div
              key={cor.id}
              className={`border-2 p-4 space-y-3 ${
                cor.status === 'confirmed'
                  ? 'border-[#2A4D3E] bg-[#F3F0E8]'
                  : cor.status === 'rejected'
                  ? 'border-[#868682] bg-[#E2E2DE] opacity-70'
                  : 'border-[#C9382B] bg-[#FFFDF5]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 bg-[#18254A] text-white font-mono text-[10px] font-bold">
                      {cor.id}
                    </span>
                    <span className="px-2 py-0.5 bg-[#EAE3D2] border border-[#868682] font-mono text-[10px] text-[#18254A]">
                      {cor.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 font-mono text-[10px] font-bold border ${
                        cor.origin === 'Investigator Confirmed'
                          ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                          : 'bg-[#FFF8C5] border-[#D4B85A] text-[#7136B8]'
                      }`}
                    >
                      {cor.origin.toUpperCase()}
                    </span>
                  </div>
                  <h3 className="font-serif font-bold text-lg text-[#18254A] mt-1.5">
                    {cor.title}
                  </h3>
                </div>

                {/* Confidence Gauge */}
                <div className="win95-inset px-3 py-1.5 bg-[#FFFDF5] text-right shrink-0">
                  <p className="font-mono text-[10px] text-[#555551]">CONFIDENCE</p>
                  <p className="font-pixel text-2xl text-[#C9382B] leading-none">
                    {cor.confidence}%
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#242424] leading-relaxed">{cor.summary}</p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] font-mono">
                <div className="bg-[#FFFDF5] border border-[#C6C6C2] p-2">
                  <span className="text-[#555551] block">RELATED ENTITIES</span>
                  <span className="font-bold text-[#18254A]">{cor.entities.join(' • ')}</span>
                </div>
                <div className="bg-[#FFFDF5] border border-[#C6C6C2] p-2">
                  <span className="text-[#555551] block">SUPPORTING EVIDENCE</span>
                  <span className="font-bold text-[#C9382B]">
                    {cor.supportingEvidenceIds.join(', ')}
                  </span>
                </div>
                <div className="bg-[#FFFDF5] border border-[#C6C6C2] p-2">
                  <span className="text-[#555551] block">SOURCE TIMESTAMPS</span>
                  <span className="font-bold text-[#243F88]">{cor.timestamps.join(' | ')}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#C6C6C2]">
                <span className="font-mono text-xs uppercase font-bold">
                  Status:{' '}
                  <span
                    className={
                      cor.status === 'confirmed'
                        ? 'text-[#2A4D3E]'
                        : cor.status === 'rejected'
                        ? 'text-[#868682]'
                        : 'text-[#C9382B]'
                    }
                  >
                    {cor.status}
                  </span>
                </span>

                <div className="flex flex-wrap gap-2">
                  {cor.status === 'unverified' && (
                    <>
                      <RetroButton
                        variant="primary"
                        size="sm"
                        onClick={() => updateCorrelationStatus(cor.id, 'confirmed')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Match
                      </RetroButton>
                      <RetroButton
                        variant="default"
                        size="sm"
                        onClick={() => updateCorrelationStatus(cor.id, 'rejected')}
                      >
                        <XCircle className="w-3.5 h-3.5 text-[#C9382B]" /> Reject
                      </RetroButton>
                    </>
                  )}
                  <Link
                    to={`/investigator/knowledge-graph?focus=${encodeURIComponent(
                      cor.graphNodeIds[0] || ''
                    )}`}
                  >
                    <RetroButton variant="paper" size="sm">
                      <Share2 className="w-3.5 h-3.5" /> View in Knowledge Graph
                    </RetroButton>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </RetroWindow>
    </DashboardLayout>
  );
};
