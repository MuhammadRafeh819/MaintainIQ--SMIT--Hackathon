import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { LoaderCircle } from 'lucide-react';
import AppShell from './components/layout/AppShell.jsx';
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage.jsx'));
import LoginPage from './features/auth/LoginPage.jsx';
import InvitePage from './features/auth/InvitePage.jsx';
import {
  ForgotPasswordPage,
  ResetPasswordPage,
} from './features/auth/PasswordResetPages.jsx';
const AssetsPage = lazy(() => import('./features/assets/AssetsPage.jsx'));
const AssetDetailPage = lazy(() => import('./features/assets/AssetDetailPage.jsx'));
const LabelsPage = lazy(() => import('./features/assets/LabelsPage.jsx'));
const PublicAssetPage = lazy(() => import('./features/public/PublicAssetPage.jsx'));
const ReportIssuePage = lazy(() => import('./features/public/ReportIssuePage.jsx'));
const TrackingPage = lazy(() => import('./features/public/TrackingPage.jsx'));
const IssuesPage = lazy(() => import('./features/issues/IssuesPage.jsx'));
const IssueDetailPage = lazy(() => import('./features/issues/IssueDetailPage.jsx'));
const MyWorkPage = lazy(() => import('./features/issues/MyWorkPage.jsx'));
const SchedulePage = lazy(() => import('./features/maintenance/SchedulePage.jsx'));
const UsersPage = lazy(() => import('./features/users/UsersPage.jsx'));
const AssetFormPage = lazy(() => import('./features/assets/AssetFormPage.jsx'));
const AnalyticsPage = lazy(() => import('./features/analytics/AnalyticsPage.jsx'));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage.jsx'));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage.jsx'));
import { useAuth } from './context/AuthContext.jsx';

// Frontend guard is UX only — the API enforces auth on every request.
function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoaderCircle size={28} className="animate-spin text-brand-700" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function AdminRoute() {
  const { user } = useAuth();
  if (user?.role !== 'ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
}

function TechnicianRoute() {
  const { user } = useAuth();
  if (user?.role !== 'TECHNICIAN') {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <>
      <Toaster richColors position="top-right" closeButton />
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center">
            <LoaderCircle size={26} className="animate-spin text-brand-700" />
          </div>
        }
      >
        <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/invite/:token" element={<InvitePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      <Route path="/a/:publicId" element={<PublicAssetPage />} />
      <Route path="/a/:publicId/report" element={<ReportIssuePage />} />
      <Route path="/track/:issueNumber" element={<TrackingPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/dashboard"
            element={
              <Suspense
                fallback={
                  <div className="flex justify-center py-20">
                    <LoaderCircle size={26} className="animate-spin text-brand-700" />
                  </div>
                }
              >
                <DashboardPage />
              </Suspense>
            }
          />
          <Route path="/assets" element={<AssetsPage />} />
          <Route path="/assets/labels" element={<LabelsPage />} />
          <Route element={<AdminRoute />}>
            <Route path="/assets/new" element={<AssetFormPage />} />
            <Route path="/assets/:id/edit" element={<AssetFormPage />} />
          </Route>
          <Route path="/assets/:id" element={<AssetDetailPage />} />
          <Route path="/issues" element={<IssuesPage />} />
          <Route path="/issues/:id" element={<IssueDetailPage />} />
          <Route element={<TechnicianRoute />}>
            <Route path="/my-work" element={<MyWorkPage />} />
          </Route>
          <Route path="/schedule" element={<SchedulePage />} />
          <Route element={<AdminRoute />}>
            <Route path="/users" element={<UsersPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
