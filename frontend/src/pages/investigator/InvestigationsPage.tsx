import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelFolderIcon } from '@/components/retro/PixelIcons';
import { useData } from '@/context/DataContext';
import { useAuth } from '@/context/AuthContext';
import { CaseType } from '@/types/tracex';

export const InvestigationsPage: React.FC = () => {
  const { caseRecords, createCase, setActiveCaseId } = useData();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [caseType, setCaseType] = useState<CaseType>('fraud_scam');
  const [incidentStart, setIncidentStart] = useState('2026-12-01T00:00');
  const [incidentEnd, setIncidentEnd] = useState('2026-12-01T23:59');
  const [amountThreshold, setAmountThreshold] = useState('50000');
  const [summary, setSummary] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreateError(null);
    setCreating(true);
    try {
      const created = await createCase({
        name,
        location,
        case_type: caseType,
        incident_start: new Date(incidentStart).toISOString(),
        incident_end: new Date(incidentEnd).toISOString(),
        amount_threshold: amountThreshold ? Number(amountThreshold) : undefined,
        case_summary: summary,
        leadInvestigator: user?.fullName || 'Det. Elena Vance',
        investigatorId: user?.id || 'usr-inv-01',
      });
      setModalOpen(false);
      setName('');
      setLocation('');
      setSummary('');
      navigate(`/investigator/cases/${created.id}`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Investigation could not be created.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <DashboardLayout
      title="Investigations Management"
      subtitle="Isolated per-case databases (inv_{investigator_id}_{case_id}) with case context parameters"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-xs text-[#555551]">
            Showing {caseRecords.length} investigation database(s)
          </p>
          <RetroButton
            variant="danger"
            size="md"
            onClick={() => {
              setCreateError(null);
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            Create New Investigation
          </RetroButton>
        </div>

        <RetroWindow
          title="Case Registry — C:\TRACEX\DATABASES"
          icon={<PixelFolderIcon size={16} />}
          bodyClassName="bg-[#FFFDF5]"
        >
          <div className="win95-inset overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#18254A] text-[#FFFDF5] font-mono">
                  <th className="p-3">Case / DB ID</th>
                  <th className="p-3">Investigation Name</th>
                  <th className="p-3">Case Type</th>
                  <th className="p-3">Incident Window</th>
                  <th className="p-3">Threshold</th>
                  <th className="p-3">Collections</th>
                  <th className="p-3 text-right">View Case</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C6C6C2]">
                {caseRecords.map((c) => {
                  const ctx = c.collections.case;
                  return (
                    <tr key={c.id} className="hover:bg-[#F3F0E8]">
                      <td className="p-3">
                        <p className="font-mono font-bold text-[#C9382B]">{c.caseCode}</p>
                        <p className="font-mono text-[10px] text-[#555551]">{c.dbName}</p>
                      </td>
                      <td className="p-3">
                        <p className="font-serif font-bold text-sm text-[#18254A]">{c.name}</p>
                        <p className="font-mono text-[10px] text-[#555551]">{c.location}</p>
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 bg-[#EAE3D2] border border-[#868682] font-mono text-[10px] uppercase text-[#18254A]">
                          {ctx.case_type}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-[10px] text-[#242424]">
                        <div>{ctx.incident_start.slice(0, 16).replace('T', ' ')}</div>
                        <div className="text-[#555551]">→ {ctx.incident_end.slice(0, 16).replace('T', ' ')}</div>
                      </td>
                      <td className="p-3 font-mono font-bold text-[#243F88]">
                        {ctx.amount_threshold !== undefined
                          ? `₹${ctx.amount_threshold.toLocaleString()}`
                          : '—'}
                      </td>
                      <td className="p-3 font-mono text-[11px]">
                        <span className="font-bold">{c.collections.evidence.length}</span> E# •{' '}
                        <span className="font-bold">{c.collections.persons.length}</span> P# •{' '}
                        <span className="font-bold">{c.collections.nodes.length}</span> nodes
                      </td>
                      <td className="p-3 text-right">
                        <Link
                          to={`/investigator/cases/${c.id}`}
                          onClick={() => setActiveCaseId(c.id)}
                        >
                          <RetroButton variant="paper" size="sm">
                            Open DB →
                          </RetroButton>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </RetroWindow>
      </div>

      {/* Create New Investigation Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#18254A]/65 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <RetroWindow
              title="Initialize Investigation Database (case: context)"
              icon={<PixelFolderIcon size={16} />}
              titleBarVariant="crimson"
              onClose={() => setModalOpen(false)}
            >
              <form onSubmit={handleCreate} className="space-y-3">
                <div>
                  <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                    Investigation Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., UPI Mule Network Probe"
                    className="w-full win95-inset px-3 py-2 text-xs bg-[#FFFDF5]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                      case_type
                    </label>
                    <select
                      value={caseType}
                      onChange={(e) => setCaseType(e.target.value as CaseType)}
                      className="w-full win95-inset px-2.5 py-2 text-xs font-mono bg-[#FFFDF5]"
                    >
                      <option value="general">general</option>
                      <option value="fraud_scam">fraud_scam</option>
                      <option value="violent_crime">violent_crime</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                      amount_threshold (Anomaly Cutoff)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={amountThreshold}
                      onChange={(e) => setAmountThreshold(e.target.value)}
                      placeholder="50000"
                      className="w-full win95-inset px-3 py-2 text-xs font-mono bg-[#FFFDF5]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                      incident_start
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={incidentStart}
                      onChange={(e) => setIncidentStart(e.target.value)}
                      className="w-full win95-inset px-2.5 py-2 text-xs font-mono bg-[#FFFDF5]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                      incident_end
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={incidentEnd}
                      onChange={(e) => setIncidentEnd(e.target.value)}
                      className="w-full win95-inset px-2.5 py-2 text-xs font-mono bg-[#FFFDF5]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                    Primary Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., Sector 18 Financial Corridor"
                    className="w-full win95-inset px-3 py-2 text-xs bg-[#FFFDF5]"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                    case_summary (Initial Context / LLM Synthesis)
                  </label>
                  <textarea
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Global investigation parameters and initial synthesis..."
                    className="w-full win95-inset px-3 py-2 text-xs bg-[#FFFDF5]"
                  />
                </div>

                {createError && (
                  <div
                    role="alert"
                    className="bg-[#FCE8E6] border border-[#C9382B] px-3 py-2 text-xs font-mono text-[#C9382B]"
                  >
                    {createError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <RetroButton type="button" variant="default" size="sm" onClick={() => setModalOpen(false)}>
                    Cancel
                  </RetroButton>
                  <RetroButton type="submit" variant="danger" size="sm" disabled={creating}>
                    {creating ? 'Creating…' : 'Create DB & Context'}
                  </RetroButton>
                </div>
              </form>
            </RetroWindow>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};
