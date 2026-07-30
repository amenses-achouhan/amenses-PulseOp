'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';

export default function LoginPage() {
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);

    try {
      await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          organizationSlug: form.get('organizationSlug'),
          email: form.get('email'),
          password: form.get('password'),
        }),
      });
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  }

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <nav className={styles.nav}>
          <Link href="/">Home</Link>
          <Link href="/forgot-password">Forgot password</Link>
        </nav>
        <h1>Sign in</h1>
        <form className={styles.form} onSubmit={submit}>
          <label>
            Workspace slug
            <input name="organizationSlug" required />
          </label>
          <label>
            Email
            <input name="email" type="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" required />
          </label>
          <button className={styles.button} type="submit">
            Sign in
          </button>
        </form>
        {error && <div className={styles.error}>{error}</div>}
      </section>
    </main>
  );
}
