import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { AppDataProvider, useAppData } from './context/AppDataContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage, RegisterPage, ResetPasswordPage } from './pages/AuthPages';
import { ImpactAnalyticsPage } from './pages/ImpactAnalyticsPage';
import { DonorDashboard } from './pages/DonorDashboard';
import { NgoDashboard } from './pages/NgoDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import type { UserRole } from './types/database';

const RoleRedirect: React.FC = () => {
  const { currentUser, loading, passwordRecoveryActive } = useAppData();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-bg text-sm font-medium text-brand-muted">
        Loading ShareAPlate session...
      </div>
    );
  }
  if (passwordRecoveryActive) return <Navigate to="/reset-password" replace />;
  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role === 'ADMIN') return <Navigate to="/admin" replace />;
  if (currentUser.role === 'NGO') return <Navigate to="/ngo" replace />;
  return <Navigate to="/donor" replace />;
};

const ProtectedRoleRoute: React.FC<{
  allowedRole: UserRole;
  children: React.ReactNode;
}> = ({ allowedRole, children }) => {
  const { currentUser, loading } = useAppData();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-bg text-sm font-medium text-brand-muted">
        Checking permissions...
      </div>
    );
  }
  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }
  if (currentUser.role !== allowedRole) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/impact" element={<ImpactAnalyticsPage />} />
      <Route path="/dashboard" element={<RoleRedirect />} />
      <Route
        path="/donor/*"
        element={
          <ProtectedRoleRoute allowedRole="DONOR">
            <DonorDashboard />
          </ProtectedRoleRoute>
        }
      />
      <Route
        path="/ngo/*"
        element={
          <ProtectedRoleRoute allowedRole="NGO">
            <NgoDashboard />
          </ProtectedRoleRoute>
        }
      />
      <Route
        path="/admin/*"
        element={
          <ProtectedRoleRoute allowedRole="ADMIN">
            <AdminDashboard />
          </ProtectedRoleRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ToastProvider>
        <AppDataProvider>
          <AppRoutes />
        </AppDataProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
