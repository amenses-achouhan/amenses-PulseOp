/**
 * E2E test helpers.
 *
 * These helpers make direct HTTP calls to the API (port 3000) to set up test data
 * and assert on responses. They bypass the browser for data setup, keeping tests
 * focused on the user-facing flow.
 */

import type { APIResponse, Page } from '@playwright/test';
import { expect } from '@playwright/test';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const API_BASE = process.env.API_BASE_URL || 'http://localhost:3000';
const FRONTEND_BASE = process.env.FRONTEND_BASE_URL || 'http://localhost:3001';

// ---------------------------------------------------------------------------
// Test user credentials (fixed for reproducibility)
// ---------------------------------------------------------------------------
export const TEST_ORG_SLUG = 'e2e-test-org';
export const TEST_ORG_NAME = 'E2E Test Org';
export const TEST_ADMIN = {
  name: 'Admin User',
  email: 'admin@e2e.pulseops.dev',
  password: 'Admin123!@#Secure',
};
export const TEST_MEMBER = {
  name: 'Member User',
  email: 'member@e2e.pulseops.dev',
  password: 'Member123!@#Secure',
};

// ---------------------------------------------------------------------------
// API helpers
// ---------------------------------------------------------------------------

/**
 * Send a POST request to the API.
 * Automatically includes cookies from the page context for authenticated requests.
 */
export async function apiPost(
  page: Page,
  path: string,
  body: Record<string, unknown>,
): Promise<APIResponse> {
  const cookies = await page.context().cookies();
  const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');

  const res = await page.request.post(`${API_BASE}${path}`, {
    data: body,
    headers: {
      'Content-Type': 'application/json',
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
    // Playwright follows redirects by default; we want raw status codes
    maxRedirects: 0,
  });
  return res;
}

/**
 * Send a GET request to the API.
 */
export async function apiGet(
  page: Page,
  path: string,
): Promise<APIResponse> {
  const cookies = await page.context().cookies();
  const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');

  const res = await page.request.get(`${API_BASE}${path}`, {
    headers: cookieHeader ? { Cookie: cookieHeader } : {},
    maxRedirects: 0,
  });
  return res;
}

/**
 * Parse API response body as JSON.
 */
export async function parseJson(res: APIResponse): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

// ---------------------------------------------------------------------------
// Auth flow helpers
// ---------------------------------------------------------------------------

/**
 * Sign up a new workspace via the API. Returns the verification token from the
 * API response so the test can verify the email.
 */
export async function signupWorkspace(page: Page) {
  const res = await apiPost(page, '/auth/signup-workspace', {
    organizationName: TEST_ORG_NAME,
    organizationSlug: TEST_ORG_SLUG,
    name: TEST_ADMIN.name,
    email: TEST_ADMIN.email,
    password: TEST_ADMIN.password,
  });

  // Signup should succeed or return conflict (already exists from previous run)
  if (res.status() === 201) {
    const body = await parseJson(res);
    const token = (body.verificationToken as string) || '';
    return { status: 'created', verificationToken: token };
  }

  if (res.status() === 409) {
    return { status: 'exists', verificationToken: '' };
  }

  return { status: `unexpected:${res.status()}`, verificationToken: '' };
}

/**
 * Verify email using the verification token.
 */
export async function verifyEmail(page: Page, token: string) {
  const res = await apiPost(page, '/auth/verify-email', { token });
  return res.status();
}

/**
 * Login as the test admin. Returns the response (cookies set via page context).
 */
export async function loginAsAdmin(page: Page) {
  // Navigate to login page first so cookies are properly tracked
  await page.goto('/login');

  const res = await apiPost(page, '/auth/login', {
    organizationSlug: TEST_ORG_SLUG,
    email: TEST_ADMIN.email,
    password: TEST_ADMIN.password,
  });

  if (res.status() === 200) {
    // Manually set cookies from Set-Cookie headers
    const setCookieHeaders = res.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie');
    for (const header of setCookieHeaders) {
      const [cookiePair] = header.value.split(';');
      const [name, ...rest] = cookiePair.split('=');
      await page.context().addCookies([
        {
          name: name.trim(),
          value: rest.join('='),
          domain: 'localhost',
          path: '/',
          httpOnly: true,
          sameSite: 'Lax' as const,
        },
      ]);
    }
  }

  return res;
}

/**
 * Navigate to a protected page and assert we end up at the login page.
 */
export async function assertRedirectsToLogin(page: Page, url: string) {
  const res = await page.goto(url, { waitUntil: 'networkidle' });

  // Should redirect to /login
  await expect(page).toHaveURL(/\/login/);

  // If there was a redirect chain, the final response should be 200 (login page)
  if (res) {
    expect(res.status()).toBe(200);
  }
}

/**
 * Full setup: ensure the test workspace exists and admin is logged in.
 * Call this in beforeAll for tests that need an authenticated admin session.
 */
export async function ensureAuthenticatedAdmin(page: Page) {
  // Step 1: Signup (idempotent)
  const { status, verificationToken } = await signupWorkspace(page);

  // Step 2: Verify email if newly created
  if (status === 'created' && verificationToken) {
    await verifyEmail(page, verificationToken);
  }

  // Step 3: Login
  const loginRes = await loginAsAdmin(page);
  expect(loginRes.status()).toBe(200);
}
