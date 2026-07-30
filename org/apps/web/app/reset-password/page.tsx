'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';

export default function ResetPasswordPage() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const form = new FormData(event.currentTarget);
    const token =
      new URLSearchParams(window.location.search).get('token') ??
      form.get('token');

    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token,
          newPassword: form.get('newPassword'),
        }),
      });
      setMessage('Password reset. You can sign in now.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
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
          <label>
            Token
            <input name="token" />
          </label>
          <label>
            New password
            <input name="newPassword" type="password" minLength={8} required />
          </label>
          <button className={styles.button} type="submit">
            Reset password
          </button>
        </form>
        {message && <div className={styles.notice}>{message}</div>}
        {error && <div className={styles.error}>{error}</div>}
      </section>
    </main>
  );
}
