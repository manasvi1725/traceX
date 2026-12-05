import React from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { EvidenceUploadPanel } from '@/components/evidence/EvidenceUploadPanel';
import { RetroButton } from '@/components/retro/RetroWindow';

export const UserUploadPage: React.FC = () => {
  return (
    <DashboardLayout
      title="Upload Digital Evidence"
      subtitle="Submit multi-format files with automatic format detection and notes"
    >
      <div className="space-y-4">
        <EvidenceUploadPanel />
        <div className="flex justify-end">
          <Link to="/user/evidence">
            <RetroButton variant="paper" size="sm">
              Go to My Evidence Archive →
            </RetroButton>
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
};
