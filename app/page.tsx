'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers';

/** Root route: signed-in admins land on the dashboard, everyone else on login
 * (the AuthGuard on /dashboard performs the same redirect, this covers `/`). */
export default function RootPage() {
  const { ready, token } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    router.replace(token ? '/dashboard' : '/login');
  }, [ready, token, router]);

  return (
    <div className="login-page" role="status" aria-label="Loading">
      <div className="skeleton" style={{ width: 320, height: 180 }} />
    </div>
  );
}
