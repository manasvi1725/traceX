import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { CheckCircle2, Landmark, LogOut, Menu, X } from 'lucide-react';
import {
  DetectiveMagnifier,
  PixelCassetteIcon,
  PixelFloppyIcon,
  PixelFolderIcon,
  PixelInfoIcon,
  PixelMonitorIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
  PixelWarningIcon,
} from '@/components/retro/PixelIcons';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
}

const USER_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/user/dashboard', icon: <PixelMonitorIcon size={18} /> },
  { label: 'Upload Evidence', to: '/user/upload', icon: <PixelFloppyIcon size={18} /> },
  { label: 'My Evidence', to: '/user/evidence', icon: <PixelFolderIcon size={18} /> },
  { label: 'Analysis History', to: '/user/history', icon: <PixelNotepadIcon size={18} /> },
  { label: 'Profile', to: '/user/profile', icon: <PixelInfoIcon size={18} /> },
  { label: 'Settings', to: '/user/settings', icon: <PixelCassetteIcon size={18} /> },
];

const INVESTIGATOR_NAV: NavItem[] = [
  { label: 'Overview', to: '/investigator/dashboard', icon: <PixelMonitorIcon size={18} /> },
  { label: 'Investigations', to: '/investigator/investigations', icon: <PixelFolderIcon size={18} /> },
  { label: 'Evidence Repository', to: '/investigator/repository', icon: <PixelNotepadIcon size={18} /> },
  { label: 'Add Evidence', to: '/investigator/upload', icon: <PixelFloppyIcon size={18} /> },
  { label: 'Persons & Biometrics', to: '/investigator/suspects', icon: <DetectiveMagnifier size={18} /> },
  { label: 'Financial Ledger', to: '/investigator/ledger', icon: <Landmark className="w-4 h-4 text-[#2A4D3E]" /> },
  { label: 'Knowledge Graph', to: '/investigator/knowledge-graph', icon: <PixelInfoIcon size={18} /> },
  { label: 'Correlation Engine', to: '/investigator/correlation', icon: <PixelPhoneIcon size={18} /> },
  { label: 'Investigation Insights', to: '/investigator/insights', icon: <PixelWarningIcon size={18} /> },
  { label: 'Settings', to: '/investigator/settings', icon: <PixelCassetteIcon size={18} /> },
];

interface DashboardLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  title,
  subtitle,
  children,
}) => {
  const { user, logout } = useAuth();
  const { caseRecords, activeCaseId, setActiveCaseId, apiEnabled, apiStatus } = useData();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isInvestigator = user?.role === 'investigator';
  const navItems = isInvestigator ? INVESTIGATOR_NAV : USER_NAV;

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#C6C6C2] border-r-2 border-[#555551] select-none">
      {/* Retro Header */}
      <div className="bg-gradient-to-r from-[#18254A] to-[#243F88] text-white px-3 py-3 flex items-center justify-between border-b-2 border-[#555551]">
        <div className="flex items-center gap-2">
          <div className="win95-panel p-1 bg-[#FFFDF5]">
            <DetectiveMagnifier size={18} />
          </div>
          <div>
            <p className="font-serif font-extrabold text-lg leading-none">
              TRACE<span className="text-[#EA55B5]">X</span>
            </p>
            <p className="font-mono text-[10px] text-[#E2E2DE] uppercase tracking-wider mt-0.5">
              {isInvestigator ? 'Control Room OS' : 'User Archive OS'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden win95-btn p-1 text-[#242424]"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* User Card */}
      <div className="p-3 border-b border-[#868682] bg-[#E2E2DE]">
        <div className="win95-inset p-2.5 bg-[#FFFDF5] flex items-center gap-2.5">
          <div className="w-9 h-9 bg-[#18254A] text-[#FFFDF5] font-mono text-xs font-bold flex items-center justify-center shrink-0 border border-[#C9382B]">
            {user?.avatarInitials || 'TX'}
          </div>
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold text-[#18254A] truncate">
              {user?.fullName || 'Investigator'}
            </p>
            <p className="font-mono text-[10px] text-[#C9382B] uppercase font-semibold">
              {isInvestigator ? `Badge ${user?.badgeNumber || 'INV-4092'}` : 'Contributor Mode'}
            </p>
          </div>
        </div>

        {isInvestigator && (
          <div className="mt-2.5">
            <label className="block font-mono text-[10px] font-bold uppercase text-[#555551] mb-1">
              Active Case DB
            </label>
            <select
              value={activeCaseId}
              onChange={(e) => setActiveCaseId(e.target.value)}
              className="w-full win95-inset px-2 py-1 text-xs font-mono bg-[#FFFDF5] text-[#18254A]"
            >
              {caseRecords.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.caseCode} ({c.collections.case.case_type}) — {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto retro-scroll p-2 space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 px-2.5 py-2 text-xs font-mono transition-colors border',
                isActive
                  ? 'bg-[#18254A] text-[#FFFDF5] border-[#18254A] shadow-[2px_2px_0_#C9382B] font-bold'
                  : 'bg-[#E2E2DE]/70 text-[#242424] border-transparent hover:bg-[#FFFDF5] hover:border-[#868682]'
              )
            }
          >
            <span className="shrink-0">{item.icon}</span>
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Bottom Status + Logout */}
      <div className="p-2.5 border-t border-[#868682] bg-[#C6C6C2] space-y-2">
        <div
          className={`win95-inset px-2 py-1 text-[10px] font-mono leading-tight ${
            apiEnabled && apiStatus === 'connected'
              ? 'bg-[#E6F4EA] text-[#2A4D3E]'
              : apiEnabled && apiStatus === 'error'
              ? 'bg-[#FCE8E6] text-[#C9382B]'
              : 'bg-[#FFF8C5] text-[#242424]'
          }`}
        >
          {apiEnabled
            ? `Backend API: ${apiStatus.toUpperCase()}`
            : 'Local Schema Store Active (configure API in Settings)'}
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full win95-btn px-3 py-2 flex items-center justify-center gap-2 font-mono text-xs font-bold text-[#C9382B] hover:bg-[#FCE8E6]"
        >
          <LogOut className="w-3.5 h-3.5" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex paper-texture text-[#242424]">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-[#18254A]/60"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#C6C6C2] border-b-2 border-[#555551] px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden win95-btn p-1.5"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-serif font-extrabold text-lg sm:text-xl text-[#18254A] truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="font-mono text-[11px] text-[#555551] truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div
            className="flex items-center gap-2 win95-inset px-2.5 py-1 bg-[#E6F4EA] text-[#2A4D3E] shrink-0"
            role="status"
            aria-label="Signed in with Clerk"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold text-[#18254A]">
              CLERK SIGNED IN
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
