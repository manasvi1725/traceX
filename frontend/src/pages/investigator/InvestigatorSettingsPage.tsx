import React, { useState } from 'react';
import { CheckCircle2, RefreshCw, Server, WifiOff } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelCassetteIcon } from '@/components/retro/PixelIcons';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';

export const InvestigatorSettingsPage: React.FC = () => {
  const { user } = useAuth();
  const {
    apiBaseUrl,
    apiEnabled,
    apiStatus,
    apiError,
    configureBackendApi,
    refreshCaseFromBackend,
    activeCase,
  } = useData();

  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [liveEnabled, setLiveEnabled] = useState(apiEnabled);
  const [requireHumanSignOff, setRequireHumanSignOff] = useState(true);
  const [probeMessage, setProbeMessage] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const handleSaveEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setProbeMessage(null);
    await configureBackendApi(urlInput, liveEnabled);
    setProbeMessage(
      liveEnabled
        ? `Live backend endpoint saved (${urlInput}).`
        : 'Switched to local schema-aligned store.'
    );
  };

  const handleTestHealth = async () => {
    setTesting(true);
    setProbeMessage(null);
    try {
      const result = await configureBackendApi(urlInput, true);
      setLiveEnabled(true);
      setProbeMessage(
        result
          ? `${result.ok ? 'OK' : 'FAILED'} (${result.latencyMs}ms): ${result.message}`
          : 'Backend health check was not run.'
      );
    } catch (err) {
      setProbeMessage(err instanceof Error ? err.message : 'Backend health check failed.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <DashboardLayout
      title="Control Room & Live Backend Configuration"
      subtitle="Configure the EvidenceIntelligencePipelineSchema API endpoint and forensics safeguards"
    >
      <div className="max-w-2xl space-y-5">
        <RetroWindow
          title="Live Backend Endpoint URL"
          icon={<Server className="w-4 h-4 text-white" />}
          titleBarVariant="navy"
          bodyClassName="bg-[#FFFDF5] space-y-4"
        >
          <form onSubmit={handleSaveEndpoint} className="space-y-3">
            <div>
              <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                Backend API Base URL (VITE_API_BASE_URL)
              </label>
              <input
                type="url"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="http://127.0.0.1:8000"
                className="w-full win95-inset px-3 py-2 text-xs font-mono bg-[#FFFDF5]"
              />
              <p className="font-mono text-[10px] text-[#555551] mt-1">
                Target DB endpoint pattern: <code>/api/cases/{activeCase.dbName}/collections</code>
              </p>
            </div>

            <label className="flex items-center gap-2 font-mono text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={liveEnabled}
                onChange={(e) => setLiveEnabled(e.target.checked)}
                className="accent-[#18254A]"
              />
              Enable live backend sync; failed live writes are not saved locally.
            </label>

            <div className="win95-inset p-2.5 bg-[#F3F0E8] font-mono text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                {apiStatus === 'connected' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2A4D3E]" />
                ) : (
                  <WifiOff className="w-4 h-4 text-[#C9382B]" />
                )}
                Status: <strong className="uppercase">{apiStatus}</strong>
              </span>
              {apiEnabled && (
                <RetroButton
                  type="button"
                  variant="paper"
                  size="sm"
                  onClick={() => void refreshCaseFromBackend()}
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Sync Active Case
                </RetroButton>
              )}
            </div>

            {(apiError || probeMessage) && (
              <div className="space-y-2">
                {probeMessage && (
                  <div className="bg-[#E6F4EA] border border-[#2A4D3E] px-3 py-2 font-mono text-xs text-[#2A4D3E]">
                    {probeMessage}
                  </div>
                )}
                {apiError && (
                  <div
                    role="alert"
                    className="bg-[#FCE8E6] border border-[#C9382B] px-3 py-2 font-mono text-xs text-[#C9382B]"
                  >
                    {apiError}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <RetroButton
                type="button"
                variant="paper"
                size="sm"
                onClick={() => void handleTestHealth()}
                disabled={testing}
              >
                {testing ? 'Testing /health...' : 'Test /health & Connect'}
              </RetroButton>
              <RetroButton type="submit" variant="primary" size="sm">
                Save Endpoint Settings
              </RetroButton>
            </div>
          </form>
        </RetroWindow>

        <RetroWindow
          title="TraceX Control Room Safeguards"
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
              Enforce manual investigator verification for FaceNet (faces) &amp; ECAPA (voices)
            </label>
          </div>
        </RetroWindow>
      </div>
    </DashboardLayout>
  );
};
