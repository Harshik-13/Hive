import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './store/AuthContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Layout } from './components/common/Layout';
import { ProtectedRoute, RoleRoute } from './components/common/ProtectedRoute';
import { Loading } from './components/common/Loading';
import { lazy, Suspense } from 'react';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Scanner = lazy(() => import('./pages/Scanner'));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'));
const SessionsPage = lazy(() => import('./pages/SessionsPage'));
const ActivityLogsPage = lazy(() => import('./pages/ActivityLogsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const SessionDetailPage = lazy(() => import('./pages/SessionDetailPage'));
const Unauthorized = lazy(() => import('./pages/Unauthorized'));
const Forbidden = lazy(() => import('./pages/Forbidden'));
const NotFound = lazy(() => import('./pages/NotFound'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const PendingApprovalPage = lazy(() => import('./pages/PendingApprovalPage'));
const RegistrationsPage = lazy(() => import('./pages/RegistrationsPage'));
const StudentStats = lazy(() => import('./pages/StudentStats'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const AttendanceHistory = lazy(() => import('./pages/AttendanceHistory'));
const FacultyStudentsPage = lazy(() => import('./pages/FacultyStudentsPage'));
const FacultyReportsPage = lazy(() => import('./pages/FacultyReportsPage'));
const FacultyStudentDetailPage = lazy(() => import('./pages/FacultyStudentDetailPage'));
const FacultyAttendanceByDate = lazy(() => import('./pages/FacultyAttendanceByDate'));
const FacultySettingsPage = lazy(() => import('./pages/FacultySettingsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AdminStudentsPage = lazy(() => import('./pages/AdminStudentsPage'));
const AdminFacultyPage = lazy(() => import('./pages/AdminFacultyPage'));
const AdminReportsPage = lazy(() => import('./pages/AdminReportsPage'));
const AdminSettingsPage = lazy(() => import('./pages/AdminSettingsPage'));
const AdminAddFacultyPage = lazy(() => import('./pages/AdminAddFacultyPage'));
const AdminFacultyDetailPage = lazy(() => import('./pages/AdminFacultyDetailPage'));

function SettingsRoute() {
  const { user } = useAuth();
  if (user?.role === 'admin') return <AdminSettingsPage />;
  if (user?.role === 'student') return <SettingsPage />;
  return <Navigate to="/forbidden" replace />;
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<Loading fullPage />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/unauthorized" element={<Unauthorized />} />
              <Route path="/forbidden" element={<Forbidden />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/onboarding" element={<OnboardingPage />} />
              <Route path="/pending-approval" element={<PendingApprovalPage />} />
                <Route element={<Layout />}>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/dashboard" element={<Navigate to="/" replace />} />
                  <Route path="/scanner" element={<Scanner />} />
                  <Route path="/students" element={<RoleRoute roles={['admin']}><AdminStudentsPage /></RoleRoute>} />
                  <Route path="/faculty-management" element={<RoleRoute roles={['admin']}><AdminFacultyPage /></RoleRoute>} />
                  <Route path="/faculty-management/add" element={<RoleRoute roles={['admin']}><AdminAddFacultyPage /></RoleRoute>} />
                  <Route path="/faculty-management/:id" element={<RoleRoute roles={['admin']}><AdminFacultyDetailPage /></RoleRoute>} />
                  <Route path="/categories" element={<RoleRoute roles={['admin']}><CategoriesPage /></RoleRoute>} />
                  <Route path="/sessions" element={<SessionsPage />} />
                  <Route path="/activity-logs" element={<RoleRoute roles={['admin']}><ActivityLogsPage /></RoleRoute>} />
                  <Route path="/notifications" element={<RoleRoute roles={['student', 'faculty']}><NotificationsPage /></RoleRoute>} />
                  <Route path="/stats" element={<RoleRoute roles={['student']}><StudentStats /></RoleRoute>} />
                  <Route path="/stats/history" element={<RoleRoute roles={['student']}><AttendanceHistory /></RoleRoute>} />
                  <Route path="/sessions/:id" element={<SessionDetailPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/settings" element={<RoleRoute roles={['admin', 'student']}><SettingsRoute /></RoleRoute>} />
                  <Route path="/reports" element={<RoleRoute roles={['admin']}><AdminReportsPage /></RoleRoute>} />
                  <Route path="/registrations" element={<RoleRoute roles={['admin', 'faculty']}><RegistrationsPage /></RoleRoute>} />
                  <Route path="/faculty-students" element={<RoleRoute roles={['faculty', 'admin']}><FacultyStudentsPage /></RoleRoute>} />
                  <Route path="/faculty-reports" element={<RoleRoute roles={['faculty', 'admin']}><FacultyReportsPage /></RoleRoute>} />
                  <Route path="/faculty-student/:id" element={<RoleRoute roles={['faculty', 'admin']}><FacultyStudentDetailPage /></RoleRoute>} />
                  <Route path="/faculty-attendance-date" element={<RoleRoute roles={['faculty', 'admin']}><FacultyAttendanceByDate /></RoleRoute>} />
                  <Route path="/faculty-settings" element={<RoleRoute roles={['faculty', 'admin']}><FacultySettingsPage /></RoleRoute>} />
                </Route>
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
