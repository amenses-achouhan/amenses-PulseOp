'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import styles from '../page.module.css';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, ErrorAlert, FormField, Input, Select } from '../lib/components';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_OPTIONS = [
  { value: 'DEVELOPER', label: 'Developer' },
  { value: 'TECH_LEAD', label: 'Tech Lead' },
  { value: 'PROJECT_MANAGER', label: 'Project Manager' },
  { value: 'ADMIN', label: 'Admin' },
];

type Member = {
  id: string;
  status: string;
  user: { name: string | null; email?: string; status?: string };
  role: { name: string };
  team?: { id: string; name: string } | null;
};

type Team = {
  id: string;
  name: string;
  _count: { members: number };
};

const INVITE_ROLES = ['OWNER', 'ADMIN'];

export default function MembersPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');

  async function loadMembers(orgId: string) {
    const data = await apiRequest<{ members: Member[] }>(
      `/organizations/${orgId}/members`
    );
    setMembers(data.members);
  }

  async function loadTeams(orgId: string) {
    const data = await apiRequest<{ teams: Team[] }>(
      `/organizations/${orgId}/teams`
    );
    setTeams(data.teams);
  }

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login');
      return;
    }
    Promise.all([
      loadMembers(user.organizationId),
      loadTeams(user.organizationId),
    ]).finally(() => setLoading(false));
  }, [authLoading, user, router]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const email = form.get('email') as string;

    if (!EMAIL_REGEX.test(email)) {
      setEmailError('Enter a valid email address');
      return;
    }

    setInviting(true);
    try {
      await apiRequest(`/organizations/${user!.organizationId}/members`, {
        method: 'POST',
        body: JSON.stringify({
          email,
          name: form.get('name'),
          role: form.get('role'),
          teamId: form.get('teamId') || undefined,
        }),
      });
      await loadMembers(user!.organizationId);
      (event.target as HTMLFormElement).reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed');
    } finally {
      setInviting(false);
    }
  }

  if (authLoading || loading) {
    return (
      <main className={styles.shell}>
        <section className={styles.panel}>
          <p>Loading members...</p>
        </section>
      </main>
    );
  }

  const canInvite = user && INVITE_ROLES.includes(user.role);

  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <nav className={styles.nav}>
          <Link href="/dashboard">Dashboard</Link>
        </nav>
        <h1>Members</h1>

        {canInvite && (
          <>
            <h2>Invite member</h2>
            <form className={styles.form} onSubmit={invite}>
              <FormField label="Email address" error={emailError || undefined}>
                <Input
                  name="email"
                  type="email"
                  error={emailError || undefined}
                  required
                  autoComplete="email"
                  onChange={() => setEmailError('')}
                />
              </FormField>
              <FormField label="Full name">
                <Input name="name" required autoComplete="name" />
              </FormField>
              <Select
                label="Role"
                name="role"
                defaultValue="DEVELOPER"
                options={ROLE_OPTIONS}
              />
              {teams.length > 0 && (
                <Select
                  label="Team (optional)"
                  name="teamId"
                  defaultValue=""
                  options={[
                    { value: '', label: '— No team —' },
                    ...teams.map((t) => ({ value: t.id, label: t.name })),
                  ]}
                />
              )}
              <Button type="submit" loading={inviting}>
                Invite
              </Button>
            </form>
          </>
        )}

        <h2>Team members</h2>
        {members.length === 0 ? (
          <div className={styles.notice}>
            {canInvite
              ? 'No members yet. Invite your first team member above.'
              : 'No members found.'}
          </div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Team</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id}>
                  <td>{member.user.name ?? '—'}</td>
                  <td>{member.user.email ?? '—'}</td>
                  <td>{member.role.name}</td>
                  <td>{member.team?.name ?? '—'}</td>
                  <td>{member.user.status ?? member.status ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ErrorAlert message={error} />
      </section>
    </main>
  );
}
