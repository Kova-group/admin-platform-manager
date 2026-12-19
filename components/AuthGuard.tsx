'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers';
import { AppShell } from '@/components/AppShell';

/** Client-side route protection: the API enforces authorization server-side,
 * this only keeps unauthenticated visitors out of the admin shell. */
export function AuthGuard({ children }: { children: ReactNode }) {
  const { ready, token } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !token) {
      const next = encodeURIComponent(pathname ?? '/dashboard');
      router.replace(`/login?next=${next}`);
    }
  }, [ready, token, pathname, router]);

  if (!ready || !token) {
    return (
      <div className="login-page" role="status" aria-label="Loading">
        <div className="skeleton" style={{ width: 320, height: 180 }} />
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
