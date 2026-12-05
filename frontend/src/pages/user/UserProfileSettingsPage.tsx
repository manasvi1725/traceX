import React, { useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelInfoIcon } from '@/components/retro/PixelIcons';
import { useAuth } from '@/context/AuthContext';

export const UserProfileSettingsPage: React.FC<{ section: 'profile' | 'settings' }> = ({
  section,
}) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState(true);
  const [autoTagging, setAutoTagging] = useState(true);
  const [savedNotice, setSavedNotice] = useState(false);

  return (
    <DashboardLayout
      title={section === 'profile' ? 'User Profile' : 'Portal Settings'}
      subtitle="Account credentials and local prototype preferences"
    >
      <div className="max-w-2xl space-y-5">
        <RetroWindow
          title={section === 'profile' ? 'Account Dossier' : 'System Preferences'}
          icon={<PixelInfoIcon size={16} />}
          bodyClassName="bg-[#FFFDF5] space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
            <div className="win95-inset p-3">
              <p className="text-[#555551]">FULL NAME</p>
              <p className="text-sm font-bold text-[#18254A] mt-0.5">{user?.fullName}</p>
            </div>
            <div className="win95-inset p-3">
              <p className="text-[#555551]">EMAIL ADDRESS</p>
              <p className="text-sm font-bold text-[#18254A] mt-0.5">{user?.email}</p>
            </div>
            <div className="win95-inset p-3">
              <p className="text-[#555551]">ROLE</p>
              <p className="text-sm font-bold text-[#C9382B] uppercase mt-0.5">{user?.role}</p>
            </div>
            <div className="win95-inset p-3">
              <p className="text-[#555551]">AUTH MODE</p>
              <p className="text-sm font-bold text-[#243F88] mt-0.5">Prototype Mock Session</p>
            </div>
          </div>

          <div className="border-t border-[#C6C6C2] pt-3 space-y-2.5 text-xs font-mono">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={notifications}
                onChange={(e) => setNotifications(e.target.checked)}
                className="accent-[#18254A]"
              />
              Show analysis completion alerts in portal
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoTagging}
                onChange={(e) => setAutoTagging(e.target.checked)}
                className="accent-[#18254A]"
              />
              Automatically detect file extensions on drag-and-drop
            </label>
          </div>

          {savedNotice && (
            <div className="bg-[#E6F4EA] border border-[#2A4D3E] px-3 py-2 text-xs font-mono text-[#2A4D3E]">
              Preferences updated locally.
            </div>
          )}

          <div className="flex justify-end">
            <RetroButton
              variant="primary"
              size="sm"
              onClick={() => {
                setSavedNotice(true);
                setTimeout(() => setSavedNotice(false), 2000);
              }}
            >
              Save Settings
            </RetroButton>
          </div>
        </RetroWindow>
      </div>
    </DashboardLayout>
  );
};
