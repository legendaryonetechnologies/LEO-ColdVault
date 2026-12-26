import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { AgreementsPage } from './pages/AgreementsPage';
import { ChambersPage } from './pages/ChambersPage';
import { LotsPage } from './pages/LotsPage';
import { ConditionsPage } from './pages/ConditionsPage';
import { ReleasesPage } from './pages/ReleasesPage';
import { BillingPage } from './pages/BillingPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/agreements" element={<AgreementsPage />} />
          <Route path="/chambers" element={<ChambersPage />} />
          <Route path="/lots" element={<LotsPage />} />
          <Route path="/conditions" element={<ConditionsPage />} />
          <Route path="/releases" element={<ReleasesPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
