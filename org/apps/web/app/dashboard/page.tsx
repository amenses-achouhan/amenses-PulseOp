'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { invite } from '../../services/auth.service';

interface User {
    id: string;
    name: string;
    email: string;
    role: 'OWNER' | 'MAINTAINER' | 'DEVELOPER' | 'VIEWER';
    tenant: {
        id: string;
        name: string;
    };
}

export default function DashboardPage() {
    const router = useRouter();

    const [user, setUser] = useState<User | null>(null);

    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteRole, setInviteRole] = useState<
        'OWNER' | 'MAINTAINER' | 'DEVELOPER' | 'VIEWER'
    >('DEVELOPER');

    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        const token = localStorage.getItem('token');
        const storedUser = localStorage.getItem('user');

        if (!token || !storedUser) {
            router.replace('/login');
            return;
        }

        setUser(JSON.parse(storedUser));
    }, [router]);

    const logout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        router.push('/login');
    };

    const handleInvite = async () => {
        setMessage('');
        setError('');

        const token = localStorage.getItem('token');

        if (!token) {
            router.push('/login');
            return;
        }

        if (!inviteEmail.trim()) {
            setError('Please enter an email.');
            return;
        }

        try {
            setLoading(true);

            await invite(
                {
                    email: inviteEmail,
                    role: inviteRole,
                },
                token
            );

            setMessage('Invitation sent successfully!');
            setInviteEmail('');
            setInviteRole('DEVELOPER');
        } catch (err) {
            if (err instanceof Error) {
                setError(err.message);
            } else {
                setError('Something went wrong.');
            }
        } finally {
            setLoading(false);
        }
    };

    if (!user) {
        return (
            <div
                style={{
                    minHeight: '100vh',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    fontSize: '18px',
                }}
            >
                Loading...
            </div>
        );
    }

    return (
        <main
            style={{
                minHeight: '100vh',
                background:
                    'linear-gradient(135deg,#eef2ff,#f8f9ff,#f3e8ff)',
                padding: '40px',
                fontFamily: 'Arial, sans-serif',
            }}
        >
            <div
                style={{
                    maxWidth: '900px',
                    margin: '0 auto',
                }}
            >
                {/* Header */}

                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '30px',
                    }}
                >
                    <div>
                        <h1
                            style={{
                                margin: 0,
                                color: '#4f46e5',
                            }}
                        >
                            PulseOps
                        </h1>

                        <p
                            style={{
                                marginTop: '6px',
                                color: '#6b7280',
                            }}
                        >
                            Authentication Dashboard
                        </p>
                    </div>

                    <button
                        onClick={logout}
                        style={{
                            padding: '10px 20px',
                            border: 'none',
                            borderRadius: '10px',
                            background: '#ef4444',
                            color: 'white',
                            cursor: 'pointer',
                            fontWeight: 'bold',
                        }}
                    >
                        Logout
                    </button>
                </div>

                {/* Welcome */}

                <div
                    style={{
                        background: 'white',
                        padding: '24px',
                        borderRadius: '16px',
                        marginBottom: '25px',
                        boxShadow: '0 10px 25px rgba(0,0,0,.08)',
                    }}
                >
                    <h2
                        style={{
                            marginTop: 0,
                        }}
                    >
                        Welcome back, {user.name} 👋
                    </h2>

                    <p
                        style={{
                            color: '#6b7280',
                        }}
                    >
                        You are successfully logged into your workspace.
                    </p>
                </div>

                {/* User + Workspace */}

                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '20px',
                        marginBottom: '25px',
                    }}
                >
                    <div
                        style={{
                            background: 'white',
                            padding: '24px',
                            borderRadius: '16px',
                            boxShadow: '0 10px 25px rgba(0,0,0,.08)',
                        }}
                    >
                        <h3>User Information</h3>

                        <p>
                            <strong>Name:</strong> {user.name}
                        </p>

                        <p>
                            <strong>Email:</strong> {user.email}
                        </p>

                        <p>
                            <strong>Role:</strong>{' '}
                            <span
                                style={{
                                    background: '#ede9fe',
                                    color: '#4f46e5',
                                    padding: '4px 10px',
                                    borderRadius: '20px',
                                    fontWeight: 'bold',
                                }}
                            >
                                {user.role}
                            </span>
                        </p>
                    </div>

                    <div
                        style={{
                            background: 'white',
                            padding: '24px',
                            borderRadius: '16px',
                            boxShadow: '0 10px 25px rgba(0,0,0,.08)',
                        }}
                    >
                        <h3>Workspace</h3>

                        <p>
                            <strong>Name:</strong>{' '}
                            {user.tenant.name}
                        </p>

                        <p>
                            <strong>Tenant ID:</strong>
                        </p>

                        <p
                            style={{
                                fontSize: '14px',
                                color: '#6b7280',
                                wordBreak: 'break-word',
                            }}
                        >
                            {user.tenant.id}
                        </p>
                    </div>
                </div>

                {/* Invite */}

                <div
                    style={{
                        background: 'white',
                        padding: '24px',
                        borderRadius: '16px',
                        boxShadow: '0 10px 25px rgba(0,0,0,.08)',
                    }}
                >
                    <h2>Invite Team Member</h2>

                    <div
                        style={{
                            marginTop: '20px',
                        }}
                    >
                        <label>Email</label>

                        <input
                            type="email"
                            value={inviteEmail}
                            onChange={(e) =>
                                setInviteEmail(e.target.value)
                            }
                            placeholder="john@gmail.com"
                            style={{
                                width: '100%',
                                padding: '12px',
                                marginTop: '8px',
                                marginBottom: '20px',
                                borderRadius: '10px',
                                border: '1px solid #d1d5db',
                            }}
                        />

                        <label>Role</label>

                        <select
                            value={inviteRole}
                            onChange={(e) =>
                                setInviteRole(
                                    e.target.value as User['role']
                                )
                            }
                            style={{
                                width: '100%',
                                padding: '12px',
                                marginTop: '8px',
                                marginBottom: '20px',
                                borderRadius: '10px',
                                border: '1px solid #d1d5db',
                            }}
                        >
                            <option value="OWNER">Owner</option>
                            <option value="MAINTAINER">
                                Maintainer
                            </option>
                            <option value="DEVELOPER">
                                Developer
                            </option>
                            <option value="VIEWER">Viewer</option>
                        </select>

                        <button
                            onClick={handleInvite}
                            disabled={loading}
                            style={{
                                width: '100%',
                                padding: '14px',
                                border: 'none',
                                borderRadius: '10px',
                                background: '#4f46e5',
                                color: 'white',
                                fontSize: '16px',
                                fontWeight: 'bold',
                                cursor: 'pointer',
                            }}
                        >
                            {loading ? 'Sending...' : 'Send Invitation'}
                        </button>

                        {message && (
                            <p
                                style={{
                                    color: 'green',
                                    marginTop: '16px',
                                }}
                            >
                                {message}
                            </p>
                        )}

                        {error && (
                            <p
                                style={{
                                    color: 'red',
                                    marginTop: '16px',
                                }}
                            >
                                {error}
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </main>
    );
}