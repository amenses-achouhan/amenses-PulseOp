'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';

export default function InvitePage() {
    const params = useParams();
    const token = params.token as string;

    return (
        <main
            style={{
                minHeight: '100vh',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                background:
                    'linear-gradient(135deg, #eef2ff 0%, #f8f9ff 50%, #f3e8ff 100%)',
                padding: '2rem',
            }}
        >
            <div
                style={{
                    width: '100%',
                    maxWidth: '600px',
                    background: '#fff',
                    borderRadius: '20px',
                    padding: '40px',
                    textAlign: 'center',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.1)',
                }}
            >
                <div
                    style={{
                        width: '70px',
                        height: '70px',
                        borderRadius: '50%',
                        background: '#ede9fe',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        fontSize: '32px',
                        margin: '0 auto 20px',
                    }}
                >
                    ✉️
                </div>

                <h1
                    style={{
                        fontSize: '2rem',
                        color: '#111827',
                        marginBottom: '12px',
                    }}
                >
                    Team Invitation
                </h1>

                <p
                    style={{
                        color: '#6b7280',
                        marginBottom: '24px',
                    }}
                >
                    You have been invited to join a PulseOps workspace.
                </p>

                <div
                    style={{
                        background: '#f3f4f6',
                        padding: '16px',
                        borderRadius: '12px',
                        marginBottom: '30px',
                        wordBreak: 'break-all',
                    }}
                >
                    <strong>Invite Token</strong>
                    <br />
                    {token}
                </div>

                <Link
                    href="/signup"
                    style={{
                        display: 'inline-block',
                        padding: '14px 28px',
                        borderRadius: '12px',
                        background: 'linear-gradient(90deg,#4f46e5,#7c3aed)',
                        color: '#fff',
                        textDecoration: 'none',
                        fontWeight: 600,
                    }}
                >
                    Continue to Signup
                </Link>
            </div>
        </main>
    );
}