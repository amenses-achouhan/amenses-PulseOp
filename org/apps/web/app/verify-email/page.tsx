'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';

export default function VerifyEmailPage() {
  const [message, setMessage] = useState('Verifying email...');

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setMessage('Verification token is missing.');
      return;
    }

    apiRequest('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then(() => setMessage('Email verified. You can sign in now.'))
      .catch((error) => setMessage(error.message));
  }, []);

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <h1>Email verification</h1>
        <div className={styles.notice}>{message}</div>
        <div className={styles.actions}>
          <Link href="/login">Sign in</Link>
        </div>
      </section>
    </main>
  );
}
