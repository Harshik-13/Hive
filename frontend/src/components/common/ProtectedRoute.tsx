import { type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../store/AuthContext';
import { Loading } from './Loading';
import type { RoleName } from '@workspace/shared';

export function ProtectedRoute() {
  const { isAuthenticated, isInitializing, tokenScope, registrationStatus } = useAuth();

  if (isInitializing) {
    return <Loading fullPage />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (tokenScope === 'onboarding') {
    return <Navigate to={registrationStatus === 'profile_incomplete' ? '/onboarding' : '/pending-approval'} replace />;
  }

  return <Outlet />;
}

export function RoleRoute({ roles, children }: { roles: RoleName[]; children: ReactNode }) {
  const { user, isAuthenticated, isInitializing, tokenScope, registrationStatus } = useAuth();

  if (isInitializing) {
    return <Loading fullPage />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (tokenScope === 'onboarding') {
    return <Navigate to={registrationStatus === 'profile_incomplete' ? '/onboarding' : '/pending-approval'} replace />;
  }

  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/forbidden" replace />;
  }

  return <>{children}</>;
}
