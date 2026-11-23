import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './context/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import ProjectsPage from './pages/ProjectsPage';

// Temporary placeholders replaced on Days 6-8
function PagePlaceholder({ titleKey, subtitleKey, icon }) {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <div className="bg-brand-surface border border-brand-border rounded-xl p-6 sm:p-8 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center">
          <span className="material-icons text-xl" aria-hidden="true">
            {icon}
          </span>
        </div>
        <div>
          <h1 className="text-xl font-bold text-brand-text">
            {t(titleKey, { name: user?.full_name || '' })}
          </h1>
          {subtitleKey && (
            <p className="text-sm text-brand-muted mt-0.5">{t(subtitleKey)}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      {/* Public-only auth pages */}
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      {/* Protected application shell */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route
            path="/projects/:projectId"
            element={
              <PagePlaceholder
                titleKey="projects.title"
                subtitleKey="projects.subtitle"
                icon="workspaces"
              />
            }
          />
          <Route
            path="/notifications"
            element={
              <PagePlaceholder titleKey="nav.notifications" icon="notifications" />
            }
          />
          <Route
            path="/profile"
            element={<PagePlaceholder titleKey="nav.profile" icon="person" />}
          />
          <Route
            path="/invite/:token"
            element={<PagePlaceholder titleKey="nav.projects" icon="mail" />}
          />
        </Route>
      </Route>

      {/* Default & fallback redirects */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
