'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const form = new FormData(event.currentTarget);

    try {
      const result = await apiRequest<{ email?: { preview?: unknown } }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationSlug: form.get('organizationSlug'),
            email: form.get('email'),
          }),
        }
      );
      setMessage(
        `If an active account exists, reset instructions were sent.${result.email?.preview ? `\nDev preview: ${JSON.stringify(result.email.preview)}` : ''}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset request failed');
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
          <label>
            Workspace slug
            <input name="organizationSlug" required />
          </label>
          <label>
            Email
            <input name="email" type="email" required />
          </label>
          <button className={styles.button} type="submit">
            Send reset link
          </button>
        </form>
        {message && <div className={styles.notice}>{message}</div>}
        {error && <div className={styles.error}>{error}</div>}
      </section>
    </main>
  );
}
