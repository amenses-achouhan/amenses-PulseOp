'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';

export default function DashboardPage() {
  const [message, setMessage] = useState('Loading session...');

  useEffect(() => {
    apiRequest<{ auth: { email: string; role: string; organizationId: string } }>(
      '/auth/me'
    )
      .then((data) =>
        setMessage(
          `Signed in as ${data.auth.email} with ${data.auth.role} access.`
        )
      )
      .catch(() => {
        window.location.href = '/login';
      });
  }, []);

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <nav className={styles.nav}>
          <Link href="/members">Members</Link>
          <Link href="/login">Sign out from login page</Link>
        </nav>
        <p className={styles.eyebrow}>Dashboard</p>
        <h1>PulseOps workspace</h1>
        <div className={styles.notice}>{message}</div>
      </section>
    </main>
  );
}
