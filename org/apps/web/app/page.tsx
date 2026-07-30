'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import styles from './page.module.css';
import { useAuth } from './lib/auth';
import { Button } from './lib/components';

export default function Home() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <p className={styles.eyebrow}>PulseOps</p>
        <h1>Real-time engineering intelligence</h1>
        <p>
          PulseOps connects your GitHub repositories, tracks events, and
          surfaces actionable insights — so your team can ship with confidence.
        </p>
        <ul style={{ textAlign: 'left', margin: '16px 0', paddingLeft: 20 }}>
          <li>Aggregate pull requests, deployments, and alerts in one view</li>
          <li>AI-powered summaries of what changed and why</li>
          <li>Role-based access for workspace teams</li>
        </ul>
        <div className={styles.actions}>
          {loading ? (
            <p>Loading...</p>
          ) : user ? (
            <>
              <Link href="/dashboard">Dashboard</Link>
              <Link href="/members">Members</Link>
              <Button
                variant="secondary"
                onClick={async () => {
                  await logout();
                  router.push('/');
                }}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link href="/signup">Create workspace</Link>
              <Link href="/login">Sign in</Link>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
