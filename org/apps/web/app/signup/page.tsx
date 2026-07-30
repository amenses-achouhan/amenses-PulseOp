'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';
import { Button, ErrorAlert, FormField, Input } from '../lib/components';

export default function SignupPage() {
  const router = useRouter();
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
            phone: form.get('phone') || undefined,
          }),
        }
      );
      const previewMsg = result.email?.preview
        ? `\n\nDev preview:\n${JSON.stringify(result.email.preview, null, 2)}`
        : '';
      setMessage(
        `Workspace created. Check verification email.${previewMsg}`
      );
      // Redirect to login after brief message display
      setTimeout(() => router.push('/login'), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setLoading(false);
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
          <FormField label="Organization name">
            <Input name="organizationName" required placeholder="ACME Corp" />
          </FormField>
          <FormField label="Workspace slug">
            <Input name="workspaceSlug" required placeholder="acme-corp" />
          </FormField>
          <FormField label="Full name">
            <Input name="name" required autoComplete="name" />
          </FormField>
          <FormField label="Business email">
            <Input name="email" type="email" required autoComplete="email" />
          </FormField>
          <FormField label="Phone (optional)">
            <Input name="phone" type="tel" />
          </FormField>
          <FormField label="Password">
            <Input
              name="password"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
            />
          </FormField>
          <Button type="submit" loading={loading}>
            Create workspace
          </Button>
        </form>
        {message && (
          <div className={styles.notice}>
            {message.split('\n').map((line, i) =>
              line.startsWith('Dev preview:') || line.startsWith('{') ? (
                <pre key={i} style={{ fontSize: '0.75rem', marginTop: 8, whiteSpace: 'pre-wrap' }}>{line}</pre>
              ) : (
                <p key={i}>{line}</p>
              )
            )}
          </div>
        )}
        <ErrorAlert message={error} />
      </section>
    </main>
  );
}
