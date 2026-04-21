import { Routes, Route, Navigate } from 'react-router-dom';
import { MainLayout } from '@/layouts/MainLayout';
import { ProjectListPage } from '@/pages/ProjectList/Page';
import { CreateProjectPage } from '@/pages/CreateProject/Page';
import { EditProjectPage } from '@/pages/EditProject/Page';
import { TestConnectionPage } from '@/pages/TestConnection/Page';
import { DiscoverSourcePage } from '@/pages/DiscoverSource/Page';
import { ConfigureMappingPage } from '@/pages/ConfigureMapping/Page';
import { RunPrecheckPage } from '@/pages/RunPrecheck/Page';
import { DryRunPage } from '@/pages/DryRun/Page';
import { ExecuteMigrationPage } from '@/pages/ExecuteMigration/Page';
import { ReconcilePage } from '@/pages/Reconcile/Page';
import { DeltaSyncCutoverPage } from '@/pages/DeltaSyncCutover/Page';
import { SignoffReportPage } from '@/pages/SignoffReport/Page';
import { StepGuard } from '@/router/StepGuard';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<Navigate to="/projects" replace />} />
        <Route path="/projects" element={<ProjectListPage />} />
        <Route path="/projects/new" element={<CreateProjectPage />} />
        <Route path="/projects/:id/edit" element={<EditProjectPage />} />
        <Route
          path="/projects/:id/connections"
          element={
            <StepGuard step="connections">
              <TestConnectionPage />
            </StepGuard>
          }
        />
        <Route
          path="/projects/:id/discovery"
          element={
            <StepGuard step="discovery">
              <DiscoverSourcePage />
            </StepGuard>
          }
        />
        <Route
          path="/projects/:id/mapping"
          element={
            <StepGuard step="mapping">
              <ConfigureMappingPage />
            </StepGuard>
          }
        />
        <Route
          path="/projects/:id/precheck"
          element={
            <StepGuard step="precheck">
              <RunPrecheckPage />
            </StepGuard>
          }
        />
        <Route
          path="/projects/:id/dry-run"
          element={
            <StepGuard step="dry-run">
              <DryRunPage />
            </StepGuard>
          }
        />
        <Route
          path="/projects/:id/execute"
          element={
            <StepGuard step="execute">
              <ExecuteMigrationPage />
            </StepGuard>
          }
        />
        <Route
          path="/projects/:id/reconciliation"
          element={
            <StepGuard step="reconciliation">
              <ReconcilePage />
            </StepGuard>
          }
        />
        <Route
          path="/projects/:id/cutover"
          element={
            <StepGuard step="cutover">
              <DeltaSyncCutoverPage />
            </StepGuard>
          }
        />
        <Route
          path="/projects/:id/signoff"
          element={
            <StepGuard step="signoff">
              <SignoffReportPage />
            </StepGuard>
          }
        />
      </Route>
    </Routes>
  );
}
