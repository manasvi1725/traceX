import React, { useMemo, useState } from 'react';
import { Landmark, AlertTriangle, ArrowRight } from 'lucide-react';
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
import { PixelNotepadIcon } from '@/components/retro/PixelIcons';
import { useData } from '@/context/DataContext';

export const FinancialLedgerPage: React.FC = () => {
  const { activeCase, linkAccountToPerson } = useData();
  const col = activeCase.collections;
  const threshold = col.case.amount_threshold ?? 50000;
  const [onlyAboveThreshold, setOnlyAboveThreshold] = useState(false);

  const filteredTxns = useMemo(() => {
    return col.transactions.filter((tx) => !onlyAboveThreshold || tx.amount >= threshold);
  }, [col.transactions, onlyAboveThreshold, threshold]);

  const totalVolume = useMemo(
    () => col.transactions.reduce((sum, tx) => sum + tx.amount, 0),
    [col.transactions]
  );

  const flaggedTxns = useMemo(
    () => col.transactions.filter((tx) => tx.amount >= threshold),
    [col.transactions, threshold]
  );

  const chartData = useMemo(() => {
    const map = new Map<string, number>();
    col.transactions.forEach((tx) => {
      const key = tx.dst.replace('account:', '');
      map.set(key, (map.get(key) || 0) + tx.amount);
    });
    return Array.from(map.entries()).map(([account, amount]) => ({ account, amount }));
  }, [col.transactions]);

  const personLabel = (pid?: string | null) => {
    if (!pid) return 'Unlinked';
    const found = col.persons.find((p) => p._id === pid);
    return found ? `${found._id}: ${found.name}` : pid;
  };

  return (
    <DashboardLayout
      title="Financial Accounts & Double-Entry Ledger"
      subtitle={`DB: ${activeCase.dbName} — Tracking accounts (bank/upi/crypto) and threshold anomalies`}
    >
      <div className="space-y-5">
        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <RetroWindow
            title="Tracked Accounts"
            icon={<Landmark className="w-4 h-4 text-white" />}
            titleBarVariant="navy"
            bodyClassName="bg-[#FFFDF5]"
          >
            <span className="font-pixel text-5xl text-[#18254A] leading-none">
              {col.accounts.length}
            </span>
          </RetroWindow>

          <RetroWindow
            title="Total Ledger Volume"
            icon={<PixelNotepadIcon size={16} />}
            titleBarVariant="blue"
            bodyClassName="bg-[#FFFDF5]"
          >
            <span className="font-pixel text-4xl text-[#243F88] leading-none">
              ₹{totalVolume.toLocaleString()}
            </span>
          </RetroWindow>

          <RetroWindow
            title={`>= Threshold (₹${threshold.toLocaleString()})`}
            icon={<AlertTriangle className="w-4 h-4 text-white" />}
            titleBarVariant="crimson"
            bodyClassName="bg-[#FFFDF5]"
          >
            <span className="font-pixel text-5xl text-[#C9382B] leading-none">
              {flaggedTxns.length}
            </span>
          </RetroWindow>
        </div>

        {/* Accounts & Inflow Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7">
            <RetroWindow
              title={`Accounts Registry (${col.accounts.length})`}
              icon={<Landmark className="w-4 h-4 text-white" />}
              bodyClassName="bg-[#FFFDF5]"
            >
              {col.accounts.length === 0 ? (
                <p className="font-mono text-xs text-[#555551] py-6 text-center">
                  No accounts registered in {activeCase.caseCode}. Upload a transactions CSV to
                  populate.
                </p>
              ) : (
                <div className="win95-inset overflow-x-auto">
                  <table className="w-full text-left font-mono text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#18254A] text-[#FFFDF5]">
                        <th className="p-2.5">Account ID</th>
                        <th className="p-2.5">type</th>
                        <th className="p-2.5">holder_name</th>
                        <th className="p-2.5">person_id</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C6C6C2]">
                      {col.accounts.map((acc) => (
                        <tr key={acc._id} className="hover:bg-[#F3F0E8]">
                          <td className="p-2.5 font-bold text-[#18254A]">{acc._id}</td>
                          <td className="p-2.5 uppercase">{acc.type}</td>
                          <td className="p-2.5">{acc.holder_name}</td>
                          <td className="p-2.5">
                            <select
                              value={acc.person_id || ''}
                              onChange={(e) =>
                                linkAccountToPerson(activeCase.id, {
                                  ...acc,
                                  person_id: e.target.value || null,
                                })
                              }
                              className="win95-inset px-2 py-1 text-[11px] bg-[#FFFDF5]"
                              aria-label={`Assign person for ${acc._id}`}
                            >
                              <option value="">Unlinked ({personLabel(acc.person_id)})</option>
                              {col.persons.map((p) => (
                                <option key={p._id} value={p._id}>
                                  {p._id}: {p.name}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </RetroWindow>
          </div>

          <div className="lg:col-span-5">
            <RetroWindow
              title="Destination Inflow Breakdown"
              icon={<PixelNotepadIcon size={16} />}
              bodyClassName="bg-[#FFFDF5]"
            >
              <div className="h-56">
                {chartData.length === 0 ? (
                  <p className="font-mono text-xs text-[#555551] py-20 text-center">
                    No transaction flow data yet.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <XAxis dataKey="account" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="amount" fill="#C9382B" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </RetroWindow>
          </div>
        </div>

        {/* Double-Entry Transactions Table */}
        <RetroWindow
          title={`Double-Entry Transactions (${filteredTxns.length})`}
          icon={<PixelNotepadIcon size={16} />}
          bodyClassName="bg-[#FFFDF5] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-xs text-[#555551]">
              Rows ≥ case.amount_threshold (₹{threshold.toLocaleString()}) are highlighted in crimson.
            </p>
            <RetroButton
              variant={onlyAboveThreshold ? 'danger' : 'paper'}
              size="sm"
              onClick={() => setOnlyAboveThreshold((v) => !v)}
            >
              {onlyAboveThreshold ? 'Showing ≥ Threshold Only' : 'Filter ≥ Threshold'}
            </RetroButton>
          </div>

          {filteredTxns.length === 0 ? (
            <p className="font-mono text-xs text-[#555551] py-6 text-center">
              No matching transactions in {activeCase.caseCode}.
            </p>
          ) : (
            <div className="win95-inset overflow-x-auto">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead>
                  <tr className="bg-[#18254A] text-[#FFFDF5]">
                    <th className="p-2.5">ID</th>
                    <th className="p-2.5">Evidence</th>
                    <th className="p-2.5">src → dst</th>
                    <th className="p-2.5">amount</th>
                    <th className="p-2.5">time</th>
                    <th className="p-2.5">ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C6C6C2]">
                  {filteredTxns.map((tx) => {
                    const over = tx.amount >= threshold;
                    return (
                      <tr key={tx._id} className={over ? 'bg-[#FCE8E6] font-bold' : 'hover:bg-[#F3F0E8]'}>
                        <td className="p-2.5">{tx._id}</td>
                        <td className="p-2.5 text-[#243F88]">{tx.evidence_id}</td>
                        <td className="p-2.5">
                          <span className="inline-flex items-center gap-1.5">
                            {tx.src} <ArrowRight className="w-3.5 h-3.5 text-[#C9382B]" /> {tx.dst}
                          </span>
                        </td>
                        <td className="p-2.5 text-[#C9382B]">₹{tx.amount.toLocaleString()}</td>
                        <td className="p-2.5">{tx.time}</td>
                        <td className="p-2.5">{tx.ref || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </RetroWindow>
      </div>
    </DashboardLayout>
  );
};
