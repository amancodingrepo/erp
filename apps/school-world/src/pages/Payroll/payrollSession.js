import { useDatabaseSession as useRealDatabaseSession } from '../../DatabaseSession.jsx';

// Payroll-local session. View is available for a signed-in user.
// Writes follow fees.master.edit when the session lists permissions.
// A session without a permissions array still enables the buttons; the API answers 403.
// This does not change the School World session used by other modules.
function canWrite(user) {
  if (!user) return false;
  if (Array.isArray(user.roles) && (user.roles.includes('SuperAdmin') || user.roles.includes('PlatformAdmin'))) return true;
  if (Array.isArray(user.permissions)) return user.permissions.includes('fees.master.edit');
  return true;
}

export function useDatabaseSession() {
  const session = useRealDatabaseSession();
  const school = session.user?.school || null;
  const user = session.user ? { ...session.user, school } : null;
  return {
    ...session,
    user,
    workspaceUser: user ? { school } : null,
    can: (_feature, action = 'view') => Boolean(session.user) && (action === 'view' || canWrite(session.user)),
  };
}
