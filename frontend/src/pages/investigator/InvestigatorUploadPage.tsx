import React from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { EvidenceUploadPanel } from '@/components/evidence/EvidenceUploadPanel';
import { RetroButton } from '@/components/retro/RetroWindow';

export const InvestigatorUploadPage: React.FC = () => {
  return (
    <DashboardLayout
      title="Add Evidence to Investigation"
      subtitle="Upload files to automatically stage entities and expand the Knowledge Graph"
    >
      <div className="space-y-4">
        <EvidenceUploadPanel />
        <div className="flex flex-wrap justify-end gap-2">
          <Link to="/investigator/repository">
            <RetroButton variant="paper" size="sm">
              View Evidence Repository
            </RetroButton>
          </Link>
          <Link to="/investigator/knowledge-graph">
            <RetroButton variant="primary" size="sm">
              Inspect Updated Knowledge Graph →
            </RetroButton>
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
};
