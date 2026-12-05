import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelFolderIcon } from '@/components/retro/PixelIcons';
import { useData } from '@/context/DataContext';
import { useAuth } from '@/context/AuthContext';

export const InvestigationsPage: React.FC = () => {
  const { cases, createInvestigation } = useData();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [summary, setSummary] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const created = createInvestigation({
      name,
      location,
      summary,
      leadInvestigator: user?.fullName || 'Det. Elena Vance',
    });
    setModalOpen(false);
    setName('');
    setLocation('');
    setSummary('');
    navigate(`/investigator/cases/${created.id}`);
  };

  return (
    <DashboardLayout
      title="Investigations Management"
      subtitle="Active digital forensics case files and operational dossiers"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-xs text-[#555551]">
            Showing {cases.length} registered investigation file(s)
          </p>
          <RetroButton variant="danger" size="md" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" />
            Create New Investigation
          </RetroButton>
        </div>

        <RetroWindow
          title="Case Registry — C:\TRACEX\CASES"
          icon={<PixelFolderIcon size={16} />}
          bodyClassName="bg-[#FFFDF5]"
        >
          <div className="win95-inset overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#18254A] text-[#FFFDF5] font-mono">
                  <th className="p-3">Case ID</th>
                  <th className="p-3">Investigation Name</th>
                  <th className="p-3">Created Date</th>
                  <th className="p-3">Evidence Count</th>
                  <th className="p-3">Linked Suspects</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">View Case</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C6C6C2]">
                {cases.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F3F0E8]">
                    <td className="p-3 font-mono font-bold text-[#C9382B]">{c.caseCode}</td>
                    <td className="p-3">
                      <p className="font-serif font-bold text-sm text-[#18254A]">{c.name}</p>
                      <p className="font-mono text-[10px] text-[#555551]">{c.location}</p>
                    </td>
                    <td className="p-3 font-mono">{c.createdDate}</td>
                    <td className="p-3 font-mono font-bold">{c.evidenceIds.length} files</td>
                    <td className="p-3 font-mono font-bold">{c.suspectIds.length} linked</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 font-mono text-[10px] uppercase border ${
                          c.status === 'Urgent'
                            ? 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                            : c.status === 'Active'
                            ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                            : 'bg-[#FFF8C5] border-[#D4B85A] text-[#242424]'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <Link to={`/investigator/cases/${c.id}`}>
                        <RetroButton variant="paper" size="sm">
                          View Case →
                        </RetroButton>
                      </Link>
                    </td>
                  </tr>
                ))}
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
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <RetroWindow
              title="New Investigation Dossier"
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
                    placeholder="e.g., Eastside Sub-Station Intrusion"
                    className="w-full win95-inset px-3 py-2 text-xs bg-[#FFFDF5]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                    Primary Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., Sector 7 Yard"
                    className="w-full win95-inset px-3 py-2 text-xs bg-[#FFFDF5]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs font-bold text-[#18254A] mb-1">
                    Case Summary
                  </label>
                  <textarea
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Brief operational overview..."
                    className="w-full win95-inset px-3 py-2 text-xs bg-[#FFFDF5]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <RetroButton type="button" variant="default" size="sm" onClick={() => setModalOpen(false)}>
                    Cancel
                  </RetroButton>
                  <RetroButton type="submit" variant="danger" size="sm">
                    Open Case File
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
