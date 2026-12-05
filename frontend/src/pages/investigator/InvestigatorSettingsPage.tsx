import React, { useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelCassetteIcon } from '@/components/retro/PixelIcons';
import { useAuth } from '@/context/AuthContext';

export const InvestigatorSettingsPage: React.FC = () => {
  const { user } = useAuth();
  const [requireHumanSignOff, setRequireHumanSignOff] = useState(true);
  const [autoGraphUpdate, setAutoGraphUpdate] = useState(true);
  const [saved, setSaved] = useState(false);

  return (
    <DashboardLayout
      title="Control Room Settings"
      subtitle="Forensics safeguards, graph synchronization, and API endpoint configuration"
    >
      <div className="max-w-2xl space-y-5">
        <RetroWindow
          title="TraceX Control Room Configuration"
          icon={<PixelCassetteIcon size={16} />}
          bodyClassName="bg-[#FFFDF5] space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
            <div className="win95-inset p-3">
              <p className="text-[#555551]">LEAD INVESTIGATOR</p>
              <p className="font-bold text-[#18254A] mt-0.5">{user?.fullName}</p>
            </div>
            <div className="win95-inset p-3">
              <p className="text-[#555551]">BADGE / UNIT</p>
              <p className="font-bold text-[#C9382B] mt-0.5">
                {user?.badgeNumber || 'INV-4092'} • {user?.department || 'Digital Forensics'}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs font-mono border-t border-[#C6C6C2] pt-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={requireHumanSignOff}
                onChange={(e) => setRequireHumanSignOff(e.target.checked)}
                className="accent-[#18254A]"
              />
              Enforce manual investigator verification for all facial detections
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoGraphUpdate}
                onChange={(e) => setAutoGraphUpdate(e.target.checked)}
                className="accent-[#18254A]"
              />
              Automatically merge matching entities into Knowledge Graph without duplicating verified nodes
            </label>
          </div>

          {saved && (
            <div className="bg-[#E6F4EA] border border-[#2A4D3E] px-3 py-2 text-xs font-mono text-[#2A4D3E]">
              Control room preferences saved.
            </div>
          )}

          <div className="flex justify-end">
            <RetroButton
              variant="primary"
              size="sm"
              onClick={() => {
                setSaved(true);
                setTimeout(() => setSaved(false), 2000);
              }}
            >
              Apply Configuration
            </RetroButton>
          </div>
        </RetroWindow>
      </div>
    </DashboardLayout>
  );
};
