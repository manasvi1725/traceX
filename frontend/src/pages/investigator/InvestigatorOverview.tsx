import React from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import {
  DetectiveMagnifier,
  PixelFloppyIcon,
  PixelFolderIcon,
  PixelMonitorIcon,
  PixelNotepadIcon,
  PixelWarningIcon,
} from '@/components/retro/PixelIcons';
import { useData } from '@/context/DataContext';

const ACTIVITY_TREND = [
  { day: 'Nov 26', uploads: 2, edges: 1 },
  { day: 'Nov 27', uploads: 3, edges: 2 },
  { day: 'Nov 28', uploads: 6, edges: 4 },
  { day: 'Nov 29', uploads: 9, edges: 7 },
  { day: 'Nov 30', uploads: 5, edges: 5 },
  { day: 'Dec 01', uploads: 6, edges: 8 },
];

export const InvestigatorOverview: React.FC = () => {
  const { caseRecords, activeCase, correlations, activities } = useData();
  const col = activeCase.collections;

  const totalEvidenceAll = caseRecords.reduce((acc, c) => acc + c.collections.evidence.length, 0);
  const unattributedBiometrics =
    col.faces.filter((f) => !f.person_id).length +
    col.voices.filter((v) => !v.person_id).length;
  const pendingReviewEdges = col.edges.filter((e) => e.verdict !== 'supported').length;

  const formatData = [
    { name: 'image', count: col.evidence.filter((e) => e.kind === 'image').length },
    { name: 'video', count: col.evidence.filter((e) => e.kind === 'video').length },
    { name: 'txns', count: col.evidence.filter((e) => e.kind === 'transactions').length },
    { name: 'calllog', count: col.evidence.filter((e) => e.kind === 'calllog').length },
    { name: 'chat', count: col.evidence.filter((e) => e.kind === 'chat').length },
    { name: 'audio', count: col.evidence.filter((e) => e.kind === 'audio').length },
  ];

  return (
    <DashboardLayout
      title="Investigator Control Room"
      subtitle={`Active DB: ${activeCase.dbName} (${col.case.case_type})`}
    >
      <div className="space-y-6">
        {/* Top 4 KPI Retro Panels */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <RetroWindow
            title="Investigation DBs"
            icon={<PixelFolderIcon size={16} />}
            titleBarVariant="navy"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#18254A] leading-none">
                {caseRecords.length}
              </span>
              <Link to="/investigator/investigations" className="font-mono text-xs text-[#243F88] underline">
                View Cases →
              </Link>
            </div>
          </RetroWindow>

          <RetroWindow
            title="Evidence Files (E#)"
            icon={<PixelFloppyIcon size={16} />}
            titleBarVariant="blue"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#243F88] leading-none">
                {totalEvidenceAll}
              </span>
              <Link to="/investigator/repository" className="font-mono text-xs text-[#243F88] underline">
                Repository →
              </Link>
            </div>
          </RetroWindow>

          <RetroWindow
            title="Persons & Biometrics"
            icon={<DetectiveMagnifier size={16} />}
            titleBarVariant="crimson"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#C9382B] leading-none">
                {col.persons.length}
              </span>
              <Link to="/investigator/suspects" className="font-mono text-xs text-[#C9382B] underline">
                {unattributedBiometrics} Unassigned →
              </Link>
            </div>
          </RetroWindow>

          <RetroWindow
            title="Weak / Contradicted"
            icon={<PixelWarningIcon size={16} />}
            titleBarVariant="purple"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#7136B8] leading-none">
                {pendingReviewEdges}
              </span>
              <Link to="/investigator/knowledge-graph" className="font-mono text-xs text-[#7136B8] underline">
                Review Graph →
              </Link>
            </div>
          </RetroWindow>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <RetroWindow
              title="Evidence Intake & Graph Edge Compilation"
              icon={<PixelMonitorIcon size={16} />}
              bodyClassName="bg-[#FFFDF5]"
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ACTIVITY_TREND}>
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="uploads"
                      stroke="#18254A"
                      fill="#243F88"
                      fillOpacity={0.25}
                      name="Evidence Registered"
                    />
                    <Area
                      type="monotone"
                      dataKey="edges"
                      stroke="#C9382B"
                      fill="#C9382B"
                      fillOpacity={0.2}
                      name="Graph Edges"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </RetroWindow>
          </div>

          <RetroWindow
            title={`Evidence Kind Mix (${activeCase.caseCode})`}
            icon={<PixelNotepadIcon size={16} />}
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={formatData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#C9382B" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </RetroWindow>
        </div>

        {/* Recent Investigations + Activity Timeline */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <RetroWindow
            title="Investigation Databases"
            icon={<PixelFolderIcon size={16} />}
            bodyClassName="bg-[#FFFDF5] space-y-3"
          >
            {caseRecords.map((c) => (
              <div
                key={c.id}
                className="border border-[#868682] bg-[#F3F0E8] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 bg-[#18254A] text-white font-mono text-[10px] font-bold">
                      {c.caseCode}
                    </span>
                    <span className="px-1.5 py-0.5 bg-[#FCE8E6] border border-[#C9382B] text-[#C9382B] font-mono text-[10px] uppercase">
                      {c.collections.case.case_type}
                    </span>
                  </div>
                  <p className="font-serif font-bold text-base text-[#18254A] mt-1">{c.name}</p>
                  <p className="font-mono text-[11px] text-[#555551]">
                    {c.collections.evidence.length} evidence • {c.collections.persons.length} persons •{' '}
                    {c.collections.transactions.length} txns
                  </p>
                </div>
                <Link to={`/investigator/cases/${c.id}`}>
                  <RetroButton variant="paper" size="sm">
                    Open Dossier →
                  </RetroButton>
                </Link>
              </div>
            ))}
          </RetroWindow>

          <RetroWindow
            title="Investigation Activity Timeline & Recent Uploads"
            icon={<PixelNotepadIcon size={16} />}
            bodyClassName="bg-[#FFFDF5] space-y-3"
          >
            <div className="space-y-2.5">
              {activities.slice(0, 5).map((act) => (
                <div
                  key={act.id}
                  className="border-l-4 border-[#C9382B] bg-[#F3F0E8] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#555551]">
                    <span className="uppercase font-bold text-[#243F88]">{act.kind}</span>
                    <span>{act.timestamp}</span>
                  </div>
                  <p className="mt-0.5">
                    <strong>{act.actor}</strong> {act.action}{' '}
                    <span className="font-mono font-semibold text-[#18254A]">{act.target}</span>
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-[#C6C6C2] flex flex-wrap gap-2">
              <Link to="/investigator/knowledge-graph">
                <RetroButton variant="danger" size="sm">
                  Launch Knowledge Graph
                </RetroButton>
              </Link>
              <Link to="/investigator/ledger">
                <RetroButton variant="paper" size="sm">
                  Financial Ledger ({col.transactions.length})
                </RetroButton>
              </Link>
              <Link to="/investigator/correlation">
                <RetroButton variant="primary" size="sm">
                  Correlation Engine ({correlations.length})
                </RetroButton>
              </Link>
            </div>
          </RetroWindow>
        </div>
      </div>
    </DashboardLayout>
  );
};
