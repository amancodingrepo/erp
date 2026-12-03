import { useDatabaseSession as useRealDatabaseSession } from '../../DatabaseSession.jsx';

// Payroll-local session. View stays available for a signed-in user.
// Create, edit, and delete stay off until those handlers exist.
// This does not change the School World session used by other modules.
export function useDatabaseSession() {
  const session = useRealDatabaseSession();
  const school = session.user?.school || null;
  const user = session.user ? { ...session.user, school } : null;
  return {
    ...session,
    user,
    workspaceUser: user ? { school } : null,
    can: (_feature, action = 'view') => Boolean(session.user) && action === 'view',
  };
}
