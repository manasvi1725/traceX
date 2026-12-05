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
import { UserRole } from '@/types/tracex';

const RoleGuard: React.FC<{ role: UserRole; children: React.ReactNode }> = ({
  role,
  children,
}) => {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/" replace />;
  }
  if (user.role !== role) {
    return (
      <Navigate
        to={user.role === 'investigator' ? '/investigator/dashboard' : '/user/dashboard'}
        replace
      />
    );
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
                <RoleGuard role="user">
                  <UserDashboard />
                </RoleGuard>
              }
            />
            <Route
              path="/user/upload"
              element={
                <RoleGuard role="user">
                  <UserUploadPage />
                </RoleGuard>
              }
            />
            <Route
              path="/user/evidence"
              element={
                <RoleGuard role="user">
                  <UserMyEvidencePage />
                </RoleGuard>
              }
            />
            <Route
              path="/user/history"
              element={
                <RoleGuard role="user">
                  <UserHistoryPage />
                </RoleGuard>
              }
            />
            <Route
              path="/user/profile"
              element={
                <RoleGuard role="user">
                  <UserProfileSettingsPage section="profile" />
                </RoleGuard>
              }
            />
            <Route
              path="/user/settings"
              element={
                <RoleGuard role="user">
                  <UserProfileSettingsPage section="settings" />
                </RoleGuard>
              }
            />

            {/* Investigator Mode Routes */}
            <Route
              path="/investigator/dashboard"
              element={
                <RoleGuard role="investigator">
                  <InvestigatorOverview />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/investigations"
              element={
                <RoleGuard role="investigator">
                  <InvestigationsPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/cases/:caseId"
              element={
                <RoleGuard role="investigator">
                  <InvestigationWorkspace />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/repository"
              element={
                <RoleGuard role="investigator">
                  <EvidenceRepositoryPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/upload"
              element={
                <RoleGuard role="investigator">
                  <InvestigatorUploadPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/suspects"
              element={
                <RoleGuard role="investigator">
                  <SuspectDatabasePage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/ledger"
              element={
                <RoleGuard role="investigator">
                  <FinancialLedgerPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/knowledge-graph"
              element={
                <RoleGuard role="investigator">
                  <KnowledgeGraphPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/correlation"
              element={
                <RoleGuard role="investigator">
                  <CorrelationEnginePage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/insights"
              element={
                <RoleGuard role="investigator">
                  <InsightsPage />
                </RoleGuard>
              }
            />
            <Route
              path="/investigator/settings"
              element={
                <RoleGuard role="investigator">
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
