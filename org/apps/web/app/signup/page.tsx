'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';

export default function SignupPage() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const form = new FormData(event.currentTarget);

    try {
      const result = await apiRequest<{ email?: { preview?: unknown } }>(
        '/auth/signup-workspace',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationName: form.get('organizationName'),
            workspaceSlug: form.get('workspaceSlug'),
            name: form.get('name'),
            email: form.get('email'),
            password: form.get('password'),
          }),
        }
      );
      setMessage(
        `Workspace created. Check verification email.${result.email?.preview ? `\nDev preview: ${JSON.stringify(result.email.preview)}` : ''}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    }
  }

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <nav className={styles.nav}>
          <Link href="/">Home</Link>
          <Link href="/login">Sign in</Link>
        </nav>
        <h1>Create workspace</h1>
        <form className={styles.form} onSubmit={submit}>
          <label>
            Organization name
            <input name="organizationName" required />
          </label>
          <label>
            Workspace slug
            <input name="workspaceSlug" required />
          </label>
          <label>
            Full name
            <input name="name" required />
          </label>
          <label>
            Business email
            <input name="email" type="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" minLength={8} required />
          </label>
          <button className={styles.button} type="submit">
            Create workspace
          </button>
        </form>
        {message && <div className={styles.notice}>{message}</div>}
        {error && <div className={styles.error}>{error}</div>}
      </section>
    </main>
  );
}
