'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { FormEvent, Suspense, useState } from 'react';
import styles from '../page.module.css';
import { useAuth } from '../lib/auth';
import { apiRequest, ApiError } from '../lib/api';
import { Button, ErrorAlert, FormField, Input, LoadingSpinner } from '../lib/components';

function ChangePasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason');
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    const form = new FormData(event.currentTarget);

    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: form.get('currentPassword'),
          newPassword: form.get('newPassword'),
        }),
      });
      // Redirect to login after forced password change, otherwise stay on page
      if (reason === 'mustChangePassword') {
        router.push('/login');
      } else {
        setMessage('Password changed successfully.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Password change failed');
      }
    } finally {
      setLoading(false);
    }
  }

  if (authLoading) {
    return (
      <main className={styles.shell}>
        <section className={styles.panel} style={{ textAlign: 'center' }}>
          <LoadingSpinner size={32} />
          <p>Loading session...</p>
        </section>
      </main>
    );
  }

  if (!user) {
    router.push('/login');
    return null;
  }

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <nav className={styles.nav}>
          <Link href={reason === 'mustChangePassword' ? '/login' : '/dashboard'}>
            {reason === 'mustChangePassword' ? 'Back to login' : 'Dashboard'}
          </Link>
        </nav>
        <h1>Change password{reason === 'mustChangePassword' ? ' (required)' : ''}</h1>
        {reason === 'mustChangePassword' && (
          <div className={styles.notice}>
            You must change your password before continuing.
          </div>
        )}
        <form className={styles.form} onSubmit={submit}>
          <FormField label="Current password">
            <Input
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
            />
          </FormField>
          <FormField label="New password">
            <Input
              name="newPassword"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
            />
          </FormField>
          <Button type="submit" loading={loading}>
            Change password
          </Button>
        </form>
        {message && <div className={styles.notice}>{message}</div>}
        <ErrorAlert message={error} />
      </section>
    </main>
  );
}

export default function ChangePasswordPage() {
  return (
    <Suspense fallback={<main className={styles.shell}><section className={styles.panel}><p>Loading...</p></section></main>}>
      <ChangePasswordForm />
    </Suspense>
  );
}
