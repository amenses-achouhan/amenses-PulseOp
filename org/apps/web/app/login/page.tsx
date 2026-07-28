'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { login } from '../../services/auth.service';

export default function LoginPage() {
    const router = useRouter();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        setLoading(true);

        try {
            const result = await login({
                email,
                password,
            });

            localStorage.setItem('token', result.token);
            localStorage.setItem(
                'user',
                JSON.stringify({
                    ...result.user,
                    role: result.role,
                    tenant: result.tenant,
                })
            );

            alert('Login successful!');

            router.push('/dashboard');
        } catch (error) {
            if (error instanceof Error) {
                alert(error.message);
            } else {
                alert('Something went wrong');
            }
        } finally {
            setLoading(false);
        }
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
                    maxWidth: '500px',
                    background: '#ffffff',
                    borderRadius: '20px',
                    padding: '40px',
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
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '32px',
                        margin: '0 auto 20px',
                    }}
                >
                    🔐
                </div>

                <h1
                    style={{
                        textAlign: 'center',
                        fontSize: '2rem',
                        marginBottom: '8px',
                        color: '#111827',
                    }}
                >
                    Welcome Back
                </h1>

                <p
                    style={{
                        textAlign: 'center',
                        color: '#6b7280',
                        marginBottom: '35px',
                    }}
                >
                    Log in to continue to PulseOps.
                </p>

                <form
                    onSubmit={handleSubmit}
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '18px',
                    }}
                >
                    <div>
                        <label style={{ fontWeight: 600 }}>Email</label>

                        <input
                            type="email"
                            placeholder="Enter your email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            style={inputStyle}
                        />
                    </div>

                    <div>
                        <label style={{ fontWeight: 600 }}>Password</label>

                        <input
                            type="password"
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            style={inputStyle}
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        style={{
                            marginTop: '15px',
                            padding: '15px',
                            border: 'none',
                            borderRadius: '12px',
                            cursor: 'pointer',
                            background: 'linear-gradient(90deg,#4f46e5,#7c3aed)',
                            color: '#fff',
                            fontSize: '16px',
                            fontWeight: 600,
                        }}
                    >
                        {loading ? 'Logging In...' : 'Login'}
                    </button>
                </form>

                <p
                    style={{
                        textAlign: 'center',
                        marginTop: '25px',
                        color: '#6b7280',
                    }}
                >
                    Don't have an account?{' '}
                    <Link
                        href="/signup"
                        style={{
                            color: '#4f46e5',
                            textDecoration: 'none',
                            fontWeight: 600,
                        }}
                    >
                        Sign up
                    </Link>
                </p>
            </div>
        </main>
    );
}

const inputStyle: React.CSSProperties = {
    width: '100%',
    marginTop: '8px',
    padding: '14px 16px',
    borderRadius: '12px',
    border: '1px solid #d1d5db',
    fontSize: '15px',
    outline: 'none',
    boxSizing: 'border-box',
};