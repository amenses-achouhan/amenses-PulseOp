'use client';

import { FormEvent, useEffect, useState } from 'react';
import styles from '../../page.module.css';
import { apiRequest } from '../../lib/api';

type Props = {
  params: Promise<{ token: string }>;
};

export default function InvitePage({ params }: Props) {
  const [token, setToken] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    params.then(({ token }) => {
      setToken(token);
      apiRequest<{
        email: string;
        organizationName: string;
        expiresAt: string;
      }>(`/invitations/${token}`)
        .then((data) =>
          setDetails(
            `${data.email} invited to ${data.organizationName}. Expires ${new Date(data.expiresAt).toLocaleString()}.`
          )
        )
        .catch((error) => setError(error.message));
    });
  }, [params]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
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
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invitation failed');
    }
  }

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <h1>Accept invitation</h1>
        {details && <div className={styles.notice}>{details}</div>}
        <form className={styles.form} onSubmit={submit}>
          <label>
            Temporary password
            <input name="temporaryPassword" type="password" required />
          </label>
          <label>
            New password
            <input name="newPassword" type="password" minLength={8} required />
          </label>
          <button className={styles.button} type="submit">
            Activate account
          </button>
        </form>
        {error && <div className={styles.error}>{error}</div>}
      </section>
    </main>
  );
}
