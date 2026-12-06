import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { DataProvider } from '@/context/DataContext';
import { LandingPage } from '@/pages/LandingPage';
import { UserDashboard } from '@/pages/user/UserDashboard';
import { UserUploadPage } from '@/pages/user/UserUploadPage';
import { UserMyEvidencePage } from '@/pages/user/UserMyEvidencePage';
import { UserHistoryPage } from '@/pages/user/UserHistoryPage';
import { UserProfileSettingsPage } from '@/pages/user/UserProfileSettingsPage';
import { InvestigatorOverview } from '@/pages/investigator/InvestigatorOverview';
import { InvestigationsPage } from '@/pages/investigator/InvestigationsPage';
import { InvestigationWorkspace } from '@/pages/investigator/InvestigationWorkspace';
import { EvidenceRepositoryPage } from '@/pages/investigator/EvidenceRepositoryPage';
import { InvestigatorUploadPage } from '@/pages/investigator/InvestigatorUploadPage';
import { SuspectDatabasePage } from '@/pages/investigator/SuspectDatabasePage';
import { FinancialLedgerPage } from '@/pages/investigator/FinancialLedgerPage';
import { KnowledgeGraphPage } from '@/pages/investigator/KnowledgeGraphPage';
import { CorrelationEnginePage } from '@/pages/investigator/CorrelationEnginePage';
import { InsightsPage } from '@/pages/investigator/InsightsPage';
import { InvestigatorSettingsPage } from '@/pages/investigator/InvestigatorSettingsPage';

const RoleGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoaded } = useAuth();
  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center font-mono text-sm text-[#18254A]">
        Verifying session…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <DataProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />

            {/* User Mode Routes */}
            <Route
              path="/user/dashboard"
              element={
                <RoleGuard>
                  <UserDashboard />
                </RoleGuard>
              }
            />
            <Route
              path="/user/upload"
              element={
                <RoleGuard>
                  <UserUploadPage />
                </RoleGuard>
              }
            />
            <Route
              path="/user/evidence"
              element={
                <RoleGuard>
                  <UserMyEvidencePage />
                </RoleGuard>
              }
            />
            <Route
              path="/user/history"
              element={
                <RoleGuard>
                  <UserHistoryPage />
                </RoleGuard>
              }
            />
            <Route
              path="/user/profile"
              element={
                <RoleGuard>
                  <UserProfileSettingsPage section="profile" />
                </RoleGuard>
              }
            />
            <Route
              path="/user/settings"
              element={
                <RoleGuard>
                  <UserProfileSettingsPage section="settings" />
                </RoleGuard>
              }
            />

            {/* Investigator Mode Routes */}
            <Route
              path="/investigator/dashboard"
              element={
                <RoleGuard>
                  <InvestigatorOverview />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/investigations"
              element={
                <RoleGuard>
                  <InvestigationsPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/cases/:caseId"
              element={
                <RoleGuard>
                  <InvestigationWorkspace />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/repository"
              element={
                <RoleGuard>
                  <EvidenceRepositoryPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/upload"
              element={
                <RoleGuard>
                  <InvestigatorUploadPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/suspects"
              element={
                <RoleGuard>
                  <SuspectDatabasePage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/ledger"
              element={
                <RoleGuard>
                  <FinancialLedgerPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/knowledge-graph"
              element={
                <RoleGuard>
                  <KnowledgeGraphPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/correlation"
              element={
                <RoleGuard>
                  <CorrelationEnginePage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/insights"
              element={
                <RoleGuard>
                  <InsightsPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/settings"
              element={
                <RoleGuard>
                  <InvestigatorSettingsPage />
                </RoleGuard>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </DataProvider>
    </AuthProvider>
  );
};

export default App;
