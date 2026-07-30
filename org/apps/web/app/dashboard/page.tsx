'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import styles from '../page.module.css';
import { useAuth } from '../lib/auth';
import { apiRequest } from '../lib/api';
import { Button, LoadingSpinner } from '../lib/components';

const ADMIN_ROLES = ['OWNER', 'ADMIN'];

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [memberCount, setMemberCount] = useState<number | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ members: unknown[] }>(
      `/organizations/${user.organizationId}/members`
    )
      .then((data) => setMemberCount(data.members.length))
      .catch(() => {});
  }, [user]);

  if (loading || !user) {
    return (
      <main className={styles.shell}>
        <section className={styles.panel} style={{ textAlign: 'center' }}>
          <LoadingSpinner size={32} />
          <p>Loading session...</p>
        </section>
      </main>
    );
  }

  const isAdmin = ADMIN_ROLES.includes(user.role);

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <nav className={styles.nav}>
          <Link href="/members">Members{memberCount !== null ? ` (${memberCount})` : ''}</Link>
          <Link href="/change-password">Change password</Link>
          <Button
            variant="danger"
            onClick={async () => {
              await logout();
              router.push('/login');
            }}
          >
            Sign out
          </Button>
        </nav>
        <p className={styles.eyebrow}>Dashboard</p>
        <h1>PulseOps workspace</h1>
        <div className={styles.notice}>
          Signed in as <strong>{user.email}</strong> with{' '}
          <strong>{user.role}</strong> access.
        </div>

        <div className={styles.notice} style={{ marginTop: 16 }}>
          <h3>Quick links</h3>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li>
              <Link href="/members">View team members{memberCount !== null ? ` (${memberCount})` : ''}</Link>
            </li>
            {isAdmin && (
              <li>
                <Link href="/members">Invite new members</Link>
              </li>
            )}
            <li>
              <Link href="/change-password">Change your password</Link>
            </li>
          </ul>
        </div>

        {memberCount !== null && (
          <div className={styles.notice} style={{ marginTop: 8 }}>
            <strong>Member count:</strong> {memberCount}
          </div>
        )}
      </section>
    </main>
  );
}
