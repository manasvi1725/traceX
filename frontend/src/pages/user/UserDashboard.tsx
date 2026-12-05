import React from 'react';
import { Link } from 'react-router-dom';
import {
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
  PixelFloppyIcon,
  PixelFolderIcon,
  PixelMonitorIcon,
  PixelNotepadIcon,
} from '@/components/retro/PixelIcons';
import { useData } from '@/context/DataContext';

export const UserDashboard: React.FC = () => {
  const { evidence, activities } = useData();

  const totalUploaded = evidence.length;
  const processedCount = evidence.filter((e) => e.status === 'processed').length;
  const pendingCount = evidence.filter(
    (e) => e.status === 'pending' || e.status === 'unverified'
  ).length;

  const categoryChartData = [
    { name: 'Images', count: evidence.filter((e) => e.category === 'image').length },
    { name: 'Audio', count: evidence.filter((e) => e.category === 'audio').length },
    { name: 'Videos', count: evidence.filter((e) => e.category === 'video').length },
    { name: 'Calls', count: evidence.filter((e) => e.category === 'call_log').length },
    { name: 'Chats', count: evidence.filter((e) => e.category === 'chat').length },
    { name: 'Docs', count: evidence.filter((e) => e.category === 'document').length },
  ];

  return (
    <DashboardLayout
      title="User Evidence Overview"
      subtitle="Submit digital files, inspect extracted leads, and monitor archive status"
    >
      <div className="space-y-6">
        {/* Summary KPI Windows */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <RetroWindow
            title="Total Uploaded Evidence"
            icon={<PixelFolderIcon size={16} />}
            titleBarVariant="navy"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#18254A] leading-none">
                {totalUploaded}
              </span>
              <span className="font-mono text-xs text-[#555551]">FILES IN ARCHIVE</span>
            </div>
          </RetroWindow>

          <RetroWindow
            title="Processed Files"
            icon={<PixelMonitorIcon size={16} />}
            titleBarVariant="blue"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#2A4D3E] leading-none">
                {processedCount}
              </span>
              <span className="font-mono text-xs text-[#2A4D3E]">INDEXED &amp; PARSED</span>
            </div>
          </RetroWindow>

          <RetroWindow
            title="Pending Analysis"
            icon={<PixelNotepadIcon size={16} />}
            titleBarVariant="purple"
            bodyClassName="bg-[#FFFDF5]"
          >
            <div className="flex items-end justify-between">
              <span className="font-pixel text-5xl text-[#C9382B] leading-none">
                {pendingCount}
              </span>
              <span className="font-mono text-xs text-[#C9382B]">AWAITING REVIEW</span>
            </div>
          </RetroWindow>
        </div>

        {/* Chart & Quick Upload CTA */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <RetroWindow
              title="Evidence Distribution by Format"
              icon={<PixelMonitorIcon size={16} />}
              bodyClassName="bg-[#FFFDF5]"
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData}>
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#243F88" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </RetroWindow>
          </div>

          <RetroWindow
            title="Quick Actions"
            icon={<PixelFloppyIcon size={16} />}
            titleBarVariant="crimson"
            bodyClassName="bg-[#FFFDF5] flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <h2 className="font-serif font-bold text-lg text-[#18254A]">
                Submit New Evidence
              </h2>
              <p className="text-xs text-[#555551] leading-relaxed">
                Upload audio recordings, photographs, CCTV clips, chat logs, or call CSV exports.
                All extracted findings are staged for human verification.
              </p>
            </div>
            <div className="space-y-2">
              <Link to="/user/upload" className="block">
                <RetroButton variant="danger" className="w-full">
                  Upload Evidence Files
                </RetroButton>
              </Link>
              <Link to="/user/evidence" className="block">
                <RetroButton variant="paper" className="w-full">
                  Browse My Evidence Archive
                </RetroButton>
              </Link>
            </div>
          </RetroWindow>
        </div>

        {/* Recent Activity */}
        <RetroWindow
          title="Recent Activity Log"
          icon={<PixelNotepadIcon size={16} />}
          bodyClassName="bg-[#FFFDF5]"
        >
          <div className="divide-y divide-[#C6C6C2]">
            {activities.slice(0, 6).map((act) => (
              <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-mono font-bold text-[#18254A]">{act.actor}</span>{' '}
                  <span className="text-[#242424]">{act.action}</span>{' '}
                  <span className="font-mono font-semibold text-[#C9382B]">{act.target}</span>
                </div>
                <span className="font-mono text-[11px] text-[#555551] shrink-0">
                  {act.timestamp}
                </span>
              </div>
            ))}
          </div>
        </RetroWindow>
      </div>
    </DashboardLayout>
  );
};
