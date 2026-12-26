import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicLayout from './layouts/PublicLayout';
import DashboardLayout from './layouts/DashboardLayout';
import { getDashboardPath } from './utils/format';

// Public & Auth Pages
import HomePage from './pages/HomePage';
import GigsPage from './pages/GigsPage';
import GigDetailPage from './pages/GigDetailPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import NotFoundPage from './pages/NotFoundPage';

// Shared Workspace Pages
import ContractsPage from './pages/ContractsPage';
import ContractDetailPage from './pages/ContractDetailPage';
import ReportsPage from './pages/ReportsPage';

// Freelancer Pages
import FreelancerDashboard from './pages/freelancer/FreelancerDashboard';
import FreelancerBidsPage from './pages/freelancer/FreelancerBidsPage';
import FreelancerSkillsPage from './pages/freelancer/FreelancerSkillsPage';

// Client Pages
import ClientDashboard from './pages/client/ClientDashboard';
import ClientGigsPage from './pages/client/ClientGigsPage';
import GigFormPage from './pages/client/GigFormPage';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminSkillsPage from './pages/admin/AdminSkillsPage';
import AdminGigsPage from './pages/admin/AdminGigsPage';
import AdminBidsPage from './pages/admin/AdminBidsPage';

function DashboardRedirect() {
  const { user } = useAuth();
  return <Navigate to={getDashboardPath(user?.role)} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            {/* Standalone Auth Pages */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Public Marketplace Layout */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/gigs" element={<GigsPage />} />
              <Route path="/gigs/:id" element={<GigDetailPage />} />
              <Route path="/users/:userId/reviews" element={<ProfilePage publicView />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            {/* Protected Dashboard Shell */}
            <Route
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardRedirect />} />

              {/* Freelancer Routes */}
              <Route
                path="/dashboard/freelancer"
                element={
                  <ProtectedRoute roles={['freelancer']}>
                    <FreelancerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/freelancer/bids"
                element={
                  <ProtectedRoute roles={['freelancer']}>
                    <FreelancerBidsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/freelancer/skills"
                element={
                  <ProtectedRoute roles={['freelancer']}>
                    <FreelancerSkillsPage />
                  </ProtectedRoute>
                }
              />

              {/* Client Routes */}
              <Route
                path="/dashboard/client"
                element={
                  <ProtectedRoute roles={['client']}>
                    <ClientDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/client/gigs"
                element={
                  <ProtectedRoute roles={['client']}>
                    <ClientGigsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/client/gigs/new"
                element={
                  <ProtectedRoute roles={['client']}>
                    <GigFormPage mode="create" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/client/gigs/:id/edit"
                element={
                  <ProtectedRoute roles={['client', 'admin']}>
                    <GigFormPage mode="edit" />
                  </ProtectedRoute>
                }
              />

              {/* Admin Routes */}
              <Route
                path="/dashboard/admin"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/admin/skills"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminSkillsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/admin/gigs"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminGigsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/admin/bids"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminBidsPage />
                  </ProtectedRoute>
                }
              />

              {/* Shared Authenticated Workspace Routes */}
              <Route path="/contracts" element={<ContractsPage />} />
              <Route path="/contracts/:id" element={<ContractDetailPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
