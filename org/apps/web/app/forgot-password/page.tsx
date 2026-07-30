'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';
import { Button, ErrorAlert, FormField, Input } from '../lib/components';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const form = new FormData(event.currentTarget);
    const email = form.get('email') as string;

    if (!EMAIL_REGEX.test(email)) {
      setEmailError('Enter a valid email address');
      return;
    }

    setLoading(true);
    try {
      const result = await apiRequest<{ email?: { preview?: unknown } }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationSlug: form.get('organizationSlug'),
            email,
          }),
        }
      );
      setMessage(
        `If an active account exists, reset instructions were sent.${result.email?.preview ? `\nDev preview: ${JSON.stringify(result.email.preview)}` : ''}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset request failed');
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
        <h1>Forgot password</h1>
        <form className={styles.form} onSubmit={submit}>
          <FormField label="Workspace slug">
            <Input name="organizationSlug" required placeholder="my-org" />
          </FormField>
          <FormField label="Business email" error={emailError || undefined}>
            <Input
              name="email"
              type="email"
              error={emailError || undefined}
              required
              autoComplete="email"
              onChange={() => setEmailError('')}
            />
          </FormField>
          <Button type="submit" loading={loading}>
            Send reset link
          </Button>
        </form>
        {message && <div className={styles.notice}>{message}</div>}
        <ErrorAlert message={error} />
      </section>
    </main>
  );
}
