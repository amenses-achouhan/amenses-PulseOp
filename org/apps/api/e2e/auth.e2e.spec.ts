/**
 * E2E tests for the authentication flow.
 *
 * These tests interact with the running Next.js frontend (port 3001) via
 * Playwright browser automation and make direct API calls (port 3000) for
 * data setup and assertions.
 *
 * Prerequisites:
 *   - Docker PostgreSQL running with migrations applied
 *   - API server running on port 3000
 *   - Web server running on port 3001
 *
 * Run: npx playwright test --config apps/api/playwright.config.ts
 */

import { test, expect } from '@playwright/test';
import {
  TEST_ORG_SLUG,
  TEST_ADMIN,
  signupWorkspace,
  verifyEmail,
  loginAsAdmin,
  assertRedirectsToLogin,
} from './helpers';

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------
test.describe('Auth E2E', () => {
  // -----------------------------------------------------------------------
  // Scenario 1: Successful signup and email verification
  // -----------------------------------------------------------------------
  test('1 — signup and email verification flow', async ({ page }) => {
    // Navigate to signup page
    await page.goto('/signup');
    await expect(page).toHaveURL(/\/signup/);

    // Fill the signup form
    await page.fill('input[name="organizationName"]', 'E2E Signup Test Org');
    await page.fill('input[name="organizationSlug"]', 'e2e-signup-test');
    await page.fill('input[name="name"]', 'Signup Tester');
    await page.fill('input[name="email"]', 'signup-tester@e2e.pulseops.dev');
    await page.fill('input[name="password"]', 'TestPass123!');

    // Submit
    await page.click('button[type="submit"]');

    // Wait for the response — should see verification message or be redirected
    await page.waitForURL(/\/verify-email|\/dashboard|\/login/, { timeout: 15000 });

    // If we got a verification token in the page, use it
    // Otherwise, try to extract from local storage or page content
    const url = page.url();

    if (url.includes('/verify-email')) {
      // The verification page may auto-verify or prompt the user
      // Wait for success message
      await expect(page.getByText('verified', { exact: false }).first()).toBeVisible({
        timeout: 10000,
      });
    }
  });

  // -----------------------------------------------------------------------
  // Scenario 2: Login flow (requires pre-created workspace)
  // -----------------------------------------------------------------------
  test('2 — login flow', async ({ page }) => {
    // Ensure workspace exists and admin is set up
    const { status, verificationToken } = await signupWorkspace(page);
    if (status === 'created' && verificationToken) {
      await verifyEmail(page, verificationToken);
    }

    // Navigate to login page
    await page.goto('/login');
    await expect(page).toHaveURL(/\/login/);

    // Fill login form
    await page.fill('input[name="organizationSlug"]', TEST_ORG_SLUG);
    await page.fill('input[name="email"]', TEST_ADMIN.email);
    await page.fill('input[name="password"]', TEST_ADMIN.password);
    await page.click('button[type="submit"]');

    // After successful login, should redirect to dashboard
    await page.waitForURL(/\/dashboard/, { timeout: 10000 });
    await expect(page.locator('text=Dashboard').first()).toBeVisible({ timeout: 5000 });
  });

  // -----------------------------------------------------------------------
  // Scenario 3: Invitation flow (requires authenticated admin)
  // -----------------------------------------------------------------------
  test('3 — invitation flow', async ({ page }) => {
    // Ensure workspace exists and admin is logged in
    const { status, verificationToken } = await signupWorkspace(page);
    if (status === 'created' && verificationToken) {
      await verifyEmail(page, verificationToken);
    }
    await loginAsAdmin(page);

    // Navigate to members page
    await page.goto('/members');
    await expect(page).toHaveURL(/\/members/);

    // Fill invitation form
    await page.fill('input[type="email"]', 'invitee@e2e.pulseops.dev');
    await page.fill('input[name="name"]', 'Invited User');

    // Select a role (DEVELOPER)
    const roleSelect = page.locator('select[name="role"]');
    await roleSelect.selectOption('DEVELOPER');

    // Submit invitation
    await page.click('button[type="submit"]');

    // Should see success or the invited member in the list
    await expect(page.getByText('invited', { exact: false }).first()).toBeVisible({
      timeout: 10000,
    });
  });

  // -----------------------------------------------------------------------
  // Scenario 4: Password reset flow
  // -----------------------------------------------------------------------
  test('4 — password reset flow', async ({ page }) => {
    // Ensure workspace exists
    const { status, verificationToken } = await signupWorkspace(page);
    if (status === 'created' && verificationToken) {
      await verifyEmail(page, verificationToken);
    }

    // Navigate to forgot-password page
    await page.goto('/forgot-password');
    await expect(page).toHaveURL(/\/forgot-password/);

    // Fill email
    await page.fill('input[type="email"]', TEST_ADMIN.email);
    await page.click('button[type="submit"]');

    // Should show success message (enumeration-safe: always shows success)
    await expect(page.getByText('sent', { exact: false }).first()).toBeVisible({
      timeout: 10000,
    });
  });

  // -----------------------------------------------------------------------
  // Scenario 5: Unauthenticated route protection
  // -----------------------------------------------------------------------
  test('5 — unauthenticated route protection', async ({ page }) => {
    // Clear any existing cookies
    await page.context().clearCookies();

    // Try to access dashboard without auth
    await assertRedirectsToLogin(page, '/dashboard');
  });

  // -----------------------------------------------------------------------
  // Scenario 6: Sign-out flow
  // -----------------------------------------------------------------------
  test('6 — sign-out flow', async ({ page }) => {
    // First, ensure we're logged in
    const { status, verificationToken } = await signupWorkspace(page);
    if (status === 'created' && verificationToken) {
      await verifyEmail(page, verificationToken);
    }
    await loginAsAdmin(page);

    // Navigate to dashboard
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard/);

    // Click sign-out button
    const signOutButton = page.locator('button:has-text("Sign out"), button:has-text("Logout"), a:has-text("Sign out")');
    await signOutButton.click();

    // Should redirect to home or login
    await page.waitForURL(/\/(login|$)/, { timeout: 10000 });

    // Verify cookies are cleared by trying to access dashboard again
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });
});
