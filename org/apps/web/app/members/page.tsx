'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';

type Member = {
  id: string;
  status: string;
  user: { name: string | null; email: string; status: string };
  role: { name: string };
  team?: { name: string } | null;
};

export default function MembersPage() {
  const [organizationId, setOrganizationId] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function loadMembers(orgId: string) {
    const rows = await apiRequest<Member[]>(`/organizations/${orgId}/members`);
    setMembers(rows);
  }

  useEffect(() => {
    apiRequest<{ auth: { organizationId: string } }>('/auth/me')
      .then((data) => {
        setOrganizationId(data.auth.organizationId);
        return loadMembers(data.auth.organizationId);
      })
      .catch(() => {
        window.location.href = '/login';
      });
  }, []);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const form = new FormData(event.currentTarget);

    try {
      const result = await apiRequest<{ email?: { preview?: unknown } }>(
        `/organizations/${organizationId}/invitations`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: form.get('name'),
            email: form.get('email'),
            role: form.get('role'),
          }),
        }
      );
      setMessage(
        `Invitation sent.${result.email?.preview ? `\nDev preview: ${JSON.stringify(result.email.preview)}` : ''}`
      );
      await loadMembers(organizationId);
      event.currentTarget.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed');
    }
  }

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <nav className={styles.nav}>
          <Link href="/dashboard">Dashboard</Link>
        </nav>
        <h1>Members</h1>
        <form className={styles.form} onSubmit={invite}>
          <label>
            Full name
            <input name="name" required />
          </label>
          <label>
            Business email
            <input name="email" type="email" required />
          </label>
          <label>
            Role
            <select name="role" defaultValue="DEVELOPER">
              <option value="OWNER">Owner</option>
              <option value="ADMIN">Admin</option>
              <option value="PROJECT_MANAGER">Project manager</option>
              <option value="TECH_LEAD">Tech lead</option>
              <option value="DEVELOPER">Developer</option>
            </select>
          </label>
          <button className={styles.button} type="submit">
            Invite member
          </button>
        </form>
        {message && <div className={styles.notice}>{message}</div>}
        {error && <div className={styles.error}>{error}</div>}
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id}>
                <td>{member.user.name ?? '-'}</td>
                <td>{member.user.email}</td>
                <td>{member.role.name}</td>
                <td>{member.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
