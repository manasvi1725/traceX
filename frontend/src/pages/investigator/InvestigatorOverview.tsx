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
  { day: 'Nov 16', uploads: 2, correlations: 1 },
  { day: 'Nov 17', uploads: 3, correlations: 2 },
  { day: 'Nov 18', uploads: 6, correlations: 4 },
  { day: 'Nov 19', uploads: 9, correlations: 7 },
  { day: 'Nov 20', uploads: 5, correlations: 5 },
  { day: 'Nov 24', uploads: 4, correlations: 3 },
];

export const InvestigatorOverview: React.FC = () => {
  const { cases, evidence, suspects, correlations, insights, activities } = useData();

  const pendingCount = evidence.filter(
    (e) => e.status === 'pending' || e.status === 'unverified' || e.status === 'flagged'
  ).length;

  const formatData = [
    { name: 'Img', count: evidence.filter((e) => e.category === 'image').length },
    { name: 'Audio', count: evidence.filter((e) => e.category === 'audio').length },
    { name: 'Video', count: evidence.filter((e) => e.category === 'video').length },
    { name: 'Calls', count: evidence.filter((e) => e.category === 'call_log').length },
    { name: 'Chats', count: evidence.filter((e) => e.category === 'chat').length },
    { name: 'Docs', count: evidence.filter((e) => e.category === 'document').length },
  ];

  return (
    <DashboardLayout
      title="Investigator Control Room"
      subtitle="Unified digital forensics overview, active case metrics, and lead triage"
    >
      <div className="space-y-6">
        {/* Top 4 KPI Retro Panels */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <RetroWindow
            title="Total Investigations"
            icon={<PixelFolderIcon size={16} />}
            titleBarVariant="navy"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#18254A] leading-none">{cases.length}</span>
              <Link to="/investigator/investigations" className="font-mono text-xs text-[#243F88] underline">
                View Cases →
              </Link>
            </div>
          </RetroWindow>

          <RetroWindow
            title="Total Evidence Files"
            icon={<PixelFloppyIcon size={16} />}
            titleBarVariant="blue"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#243F88] leading-none">{evidence.length}</span>
              <Link to="/investigator/repository" className="font-mono text-xs text-[#243F88] underline">
                Repository →
              </Link>
            </div>
          </RetroWindow>

          <RetroWindow
            title="Total Suspects"
            icon={<DetectiveMagnifier size={16} />}
            titleBarVariant="crimson"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#C9382B] leading-none">{suspects.length}</span>
              <Link to="/investigator/suspects" className="font-mono text-xs text-[#C9382B] underline">
                1 Unverified →
              </Link>
            </div>
          </RetroWindow>

          <RetroWindow
            title="Pending Review"
            icon={<PixelWarningIcon size={16} />}
            titleBarVariant="purple"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#7136B8] leading-none">{pendingCount}</span>
              <Link to="/investigator/insights" className="font-mono text-xs text-[#7136B8] underline">
                {insights.filter((i) => i.status === 'pending_review').length} Leads →
              </Link>
            </div>
          </RetroWindow>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <RetroWindow
              title="Evidence Intake & Correlation Velocity"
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
                      name="Evidence Uploads"
                    />
                    <Area
                      type="monotone"
                      dataKey="correlations"
                      stroke="#C9382B"
                      fill="#C9382B"
                      fillOpacity={0.2}
                      name="Correlations"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </RetroWindow>
          </div>

          <RetroWindow
            title="Evidence Format Mix"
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
            title="Recent Investigations"
            icon={<PixelFolderIcon size={16} />}
            bodyClassName="bg-[#FFFDF5] space-y-3"
          >
            {cases.map((c) => (
              <div
                key={c.id}
                className="border border-[#868682] bg-[#F3F0E8] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 bg-[#18254A] text-white font-mono text-[10px] font-bold">
                      {c.caseCode}
                    </span>
                    <span className="px-1.5 py-0.5 bg-[#FCE8E6] border border-[#C9382B] text-[#C9382B] font-mono text-[10px]">
                      {c.status}
                    </span>
                  </div>
                  <p className="font-serif font-bold text-base text-[#18254A] mt-1">{c.name}</p>
                  <p className="font-mono text-[11px] text-[#555551]">
                    {c.evidenceIds.length} evidence • {c.suspectIds.length} suspects • {c.location}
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
