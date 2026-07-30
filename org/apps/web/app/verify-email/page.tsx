'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ErrorAlert, LoadingSpinner } from '../lib/components';

export default function VerifyEmailPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('Verifying email...');
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setError('Verification token is missing.');
      setLoading(false);
      return;
    }

    apiRequest('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then(() => {
        setMessage('Email verified. You can sign in now.');
        setVerified(true);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('expired')) {
          setError('Verification link has expired. Please sign up again for a new verification email.');
        } else if (msg.toLowerCase().includes('already been used') || msg.toLowerCase().includes('already verified')) {
          setError('This email has already been verified. You can sign in.');
        } else {
          setError('Verification failed. The link may be invalid.');
        }
      })
      .finally(() => setLoading(false));
  }, []);

  // Auto-redirect after successful verification
  useEffect(() => {
    if (!verified) return;
    const timer = setTimeout(() => {
      // Redirect to dashboard if already authenticated, otherwise to login
      if (!authLoading && user) {
        router.push('/dashboard');
      } else {
        router.push('/login');
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [verified, authLoading, user, router]);

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <h1>Email verification</h1>
        {loading && <LoadingSpinner size={24} />}
        {!error && message && <div className={styles.notice}>{message}</div>}
        <ErrorAlert message={error} />
        {verified && (
          <div className={styles.actions}>
            <Link href="/login">Sign in now</Link>
          </div>
        )}
      </section>
    </main>
  );
}
