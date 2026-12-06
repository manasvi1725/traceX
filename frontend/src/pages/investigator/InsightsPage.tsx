import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { PixelWarningIcon } from '@/components/retro/PixelIcons';
import { useData } from '@/context/DataContext';

export const InsightsPage: React.FC = () => {
  const { insights, updateInsightStatus } = useData();

  return (
    <DashboardLayout
      title="Investigation Insights & Gap Detection"
      subtitle="AI-surfaced investigative leads, timeline overlaps, and missing evidence gaps"
    >
      <div className="space-y-4">
        <div className="bg-[#FFF8C5] border-2 border-[#D4B85A] p-3 flex items-start gap-2.5 text-xs font-mono">
          <AlertTriangle className="w-4 h-4 text-[#C9382B] shrink-0 mt-0.5" />
          <span>
            Each insight below is a potential lead linked directly to supporting evidence files and
            requires investigator verification before inclusion in official reports.
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {insights.map((ins) => (
            <RetroWindow
              key={ins.id}
              title={`${ins.id} — ${ins.severity}`}
              icon={<PixelWarningIcon size={16} />}
              titleBarVariant={ins.severity === 'Gap Detected' ? 'purple' : 'crimson'}
              bodyClassName="bg-[#FFFDF5] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 bg-[#EAE3D2] border border-[#18254A] font-mono text-[10px] font-bold text-[#18254A] uppercase">
                    {ins.severity}
                  </span>
                  <span
                    className={`px-2 py-0.5 font-mono text-[10px] uppercase border ${
                      ins.status === 'verified'
                        ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                        : ins.status === 'dismissed'
                        ? 'bg-[#E2E2DE] border-[#868682] text-[#555551]'
                        : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                    }`}
                  >
                    {ins.status.replace('_', ' ')}
                  </span>
                </div>

                <h3 className="font-serif font-bold text-lg text-[#18254A]">{ins.title}</h3>
                <p className="text-xs text-[#242424] leading-relaxed">{ins.description}</p>

                <div className="win95-inset p-2.5 bg-[#F3F0E8] text-xs">
                  <p className="font-mono text-[10px] font-bold text-[#243F88] uppercase">
                    Recommended Next Step
                  </p>
                  <p className="mt-0.5 text-[#242424]">{ins.recommendedAction}</p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ins.supportingEvidenceIds.map((id) => (
                    <span
                      key={id}
                      className="px-2 py-0.5 bg-[#18254A] text-white font-mono text-[10px]"
                    >
                      Source: {id}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#C6C6C2]">
                {ins.status === 'pending_review' ? (
                  <>
                    <RetroButton
                      variant="primary"
                      size="sm"
                      onClick={() => updateInsightStatus(ins.id, 'verified')}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verify Lead
                    </RetroButton>
                    <RetroButton
                      variant="default"
                      size="sm"
                      onClick={() => updateInsightStatus(ins.id, 'dismissed')}
                    >
                      <XCircle className="w-3.5 h-3.5 text-[#C9382B]" /> Dismiss
                    </RetroButton>
                  </>
                ) : (
                  <span className="font-mono text-xs text-[#555551]">
                    Reviewed ({ins.status})
                  </span>
                )}
              </div>
            </RetroWindow>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
};
