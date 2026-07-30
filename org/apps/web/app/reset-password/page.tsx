'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';
import { Button, ErrorAlert, FormField, Input } from '../lib/components';

const PASSWORD_MIN_LENGTH = 8;

export default function ResetPasswordPage() {
  const router = useRouter();
  const tokenFromUrl =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('token')
      : null;
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const form = new FormData(event.currentTarget);
    const newPassword = form.get('newPassword') as string;

    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      setPasswordError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
      return;
    }

    const token = tokenFromUrl ?? form.get('token') as string;
    setLoading(true);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token,
          newPassword,
        }),
      });
      setMessage('Password reset. Redirecting to sign in...');
      setTimeout(() => router.push('/login'), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <nav className={styles.nav}>
          <Link href="/login">Sign in</Link>
        </nav>
        <h1>Reset password</h1>
        <form className={styles.form} onSubmit={submit}>
          {!tokenFromUrl && (
            <FormField label="Reset token">
              <Input name="token" required />
            </FormField>
          )}
          <FormField label="New password" error={passwordError || undefined}>
            <Input
              name="newPassword"
              type="password"
              error={passwordError || undefined}
              minLength={PASSWORD_MIN_LENGTH}
              required
              autoComplete="new-password"
              onChange={() => setPasswordError('')}
            />
          </FormField>
          <Button type="submit" loading={loading}>
            Reset password
          </Button>
        </form>
        {message && <div className={styles.notice}>{message}</div>}
        <ErrorAlert message={error} />
      </section>
    </main>
  );
}
