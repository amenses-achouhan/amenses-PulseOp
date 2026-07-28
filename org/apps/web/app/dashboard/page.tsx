'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function DashboardPage() {
    const router = useRouter();

    useEffect(() => {
        const token = localStorage.getItem('token');

        if (!token) {
            router.replace('/login');
        }
    }, [router]);

    const handleLogout = () => {
        localStorage.removeItem('token');
        router.push('/login');
    };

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
                    boxShadow: '0 20px 50px rgba(0,0,0,0.1)',
                    textAlign: 'center',
                }}
            >
                <h1
                    style={{
                        fontSize: '2rem',
                        color: '#111827',
                        marginBottom: '16px',
                    }}
                >
                    🎉 Welcome to PulseOps
                </h1>

                <p
                    style={{
                        color: '#6b7280',
                        marginBottom: '30px',
                    }}
                >
                    You are successfully authenticated.
                </p>

                <button
                    onClick={handleLogout}
                    style={{
                        padding: '14px 28px',
                        border: 'none',
                        borderRadius: '12px',
                        background: 'linear-gradient(90deg,#4f46e5,#7c3aed)',
                        color: '#fff',
                        cursor: 'pointer',
                        fontWeight: 600,
                        fontSize: '15px',
                    }}
                >
                    Logout
                </button>
            </div>
        </main>
    );
}