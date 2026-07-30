'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import styles from '../../page.module.css';
import { apiRequest } from '../../lib/api';
import { Button, ErrorAlert, FormField, Input, LoadingSpinner } from '../../lib/components';

type Props = {
  params: Promise<{ token: string }>;
};

export default function InvitePage({ params }: Props) {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [fetching, setFetching] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    params.then(({ token }) => {
      setToken(token);
      apiRequest<{
        email: string;
        name: string | null;
        organizationName: string;
        expiresAt: string;
      }>(`/invitations/${token}`)
        .then((data) => {
          setInviteName(data.name ?? '');
          setInviteEmail(data.email);
          setOrganizationName(data.organizationName);
          setExpiresAt(new Date(data.expiresAt).toLocaleString());
        })
        .catch((error) => {
          // Differentiate expired vs invalid
          const msg = error.message;
          if (msg.toLowerCase().includes('expired')) {
            setError('This invitation has expired. Contact your administrator for a new one.');
          } else if (msg.toLowerCase().includes('invalid')) {
            setError('This invitation is invalid or has already been used.');
          } else {
            setError(error.message);
          }
        })
        .finally(() => setFetching(false));
    });
  }, [params]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    const form = new FormData(event.currentTarget);

    try {
      await apiRequest('/auth/complete-invitation', {
        method: 'POST',
        body: JSON.stringify({
          token,
          temporaryPassword: form.get('temporaryPassword'),
          newPassword: form.get('newPassword'),
        }),
      });
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invitation failed');
    } finally {
      setSubmitting(false);
    }
  }

  if (fetching) {
    return (
      <main className={styles.shell}>
        <section className={styles.panel} style={{ textAlign: 'center' }}>
          <LoadingSpinner size={32} />
          <p>Loading invitation details...</p>
        </section>
      </main>
    );
  }

  if (error && !inviteEmail) {
    return (
      <main className={styles.shell}>
        <section className={styles.panel}>
          <h1>Invitation error</h1>
          <ErrorAlert message={error} />
        </section>
      </main>
    );
  }

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <h1>Accept invitation</h1>
        <div className={styles.notice}>
          {inviteName ? `Hi ${inviteName}, ` : ''}You've been invited to{' '}
          <strong>{organizationName}</strong> as{' '}
          <strong>{inviteEmail}</strong>.
          <br />
          <small>Expires: {expiresAt}</small>
        </div>
        <form className={styles.form} onSubmit={submit}>
          <FormField label="Temporary password">
            <Input name="temporaryPassword" type="password" required />
          </FormField>
          <FormField label="New password">
            <Input name="newPassword" type="password" minLength={8} required />
          </FormField>
          <Button type="submit" loading={submitting}>
            Activate account
          </Button>
        </form>
        <ErrorAlert message={error} />
      </section>
    </main>
  );
}
