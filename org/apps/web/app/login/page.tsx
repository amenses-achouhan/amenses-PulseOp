'use client';

import Link from 'next/link';
import { FormEvent, Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import styles from '../page.module.css';
import { useAuth } from '../lib/auth';
import { ApiError } from '../lib/api';
import { Button, ErrorAlert, FormField, Input } from '../lib/components';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');

  function validateEmail(email: string): boolean {
    if (!EMAIL_REGEX.test(email)) {
      setEmailError('Enter a valid email address');
      return false;
    }
    setEmailError('');
    return true;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const email = form.get('email') as string;

    if (!validateEmail(email)) return;

    setLoading(true);
    try {
      await login(
        form.get('organizationSlug') as string,
        email,
        form.get('password') as string
      );
      const redirect = searchParams.get('redirect') || '/dashboard';
      router.push(redirect);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PASSWORD_CHANGE_REQUIRED') {
        router.push('/change-password?reason=mustChangePassword');
        return;
      }
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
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
          <FormField label="Workspace slug">
            <Input name="organizationSlug" required placeholder="my-org" />
          </FormField>
          <FormField label="Email" error={emailError || undefined}>
            <Input
              name="email"
              type="email"
              error={emailError || undefined}
              required
              autoComplete="email"
              onChange={() => setEmailError('')}
            />
          </FormField>
          <FormField label="Password">
            <Input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </FormField>
          <Button type="submit" loading={loading}>
            Sign in
          </Button>
        </form>
        <ErrorAlert message={error} />
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className={styles.shell}><section className={styles.panel}><p>Loading...</p></section></main>}>
      <LoginForm />
    </Suspense>
  );
}
