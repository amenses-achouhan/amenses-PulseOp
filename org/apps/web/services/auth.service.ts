import { API_BASE_URL } from '../lib/api';

export interface SignupData {
  name?: string;
  email: string;
  password: string;
  tenantName: string;
}

export interface InviteData {
  email: string;
  role: 'OWNER' | 'MAINTAINER' | 'DEVELOPER' | 'VIEWER';
}

export async function signup(data: SignupData) {
  const response = await fetch(`${API_BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || 'Signup failed');
  }

  return result;
}

export interface LoginData {
  email: string;
  password: string;
}

export async function login(data: LoginData) {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || 'Login failed');
  }

  return result;
}

export async function invite(
  data: InviteData,
  token: string
) {
  const response = await fetch(`${API_BASE_URL}/invites`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });

  const result = await response.json();

  if (!response.ok) {
    console.log(result.errors);
    throw new Error(result.message || 'Invitation failed');
  }

  return result;
}