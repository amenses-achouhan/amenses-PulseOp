import { EmailService } from './email.service';

// ---------------------------------------------------------------------------
// Use `var` so these are hoisted and accessible from jest.mock() factories.
// jest.mock() is hoisted above imports, so let/const would be in TDZ.
// ---------------------------------------------------------------------------
var mockEmailsSend: jest.Mock;
var mockResendApiKey: string | undefined;

// ---------------------------------------------------------------------------
// Mock env — the getter lets each test toggle RESEND_API_KEY at will.
// ---------------------------------------------------------------------------
jest.mock('../config/env', () => ({
  env: {
    get RESEND_API_KEY() {
      return mockResendApiKey;
    },
    EMAIL_FROM: 'PulseOps <onboarding@pulseops.dev>',
  },
}));

// ---------------------------------------------------------------------------
// Mock the Resend SDK — the factory only captures the var reference; the
// actual mock function is assigned in beforeEach().
// ---------------------------------------------------------------------------
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockEmailsSend,
    },
  })),
}));

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('EmailService', () => {
  let service: EmailService;

  beforeEach(() => {
    mockEmailsSend = jest.fn();
    jest.clearAllMocks();
  });

  // -----------------------------------------------------------------------
  // No API key – resend client stays null, calls are short-circuited
  // -----------------------------------------------------------------------
  describe('when RESEND_API_KEY is not configured', () => {
    beforeEach(() => {
      mockResendApiKey = undefined;
      service = new EmailService();
    });

    it('sendVerificationEmail returns delivered:false with preview', async () => {
      const result = await service.sendVerificationEmail({
        to: 'alice@example.com',
        name: 'Alice',
        verificationUrl: 'https://app.pulseops.dev/verify?token=abc',
      });

      expect(result).toEqual({
        delivered: false,
        reason: 'No API key configured',
        preview: { verificationUrl: 'https://app.pulseops.dev/verify?token=abc' },
      });
      expect(mockEmailsSend).not.toHaveBeenCalled();
    });

    it('sendInvitationEmail returns delivered:false with preview', async () => {
      const result = await service.sendInvitationEmail({
        to: 'bob@example.com',
        name: 'Bob',
        organizationName: 'Acme Corp',
        temporaryPassword: 'TempPass123!',
        acceptUrl: 'https://app.pulseops.dev/invite/xyz',
      });

      expect(result).toEqual({
        delivered: false,
        reason: 'No API key configured',
        preview: {
          acceptUrl: 'https://app.pulseops.dev/invite/xyz',
          temporaryPassword: 'TempPass123!',
        },
      });
      expect(mockEmailsSend).not.toHaveBeenCalled();
    });

    it('sendPasswordResetEmail returns delivered:false with preview', async () => {
      const result = await service.sendPasswordResetEmail({
        to: 'carol@example.com',
        name: 'Carol',
        resetUrl: 'https://app.pulseops.dev/reset/def',
      });

      expect(result).toEqual({
        delivered: false,
        reason: 'No API key configured',
        preview: { resetUrl: 'https://app.pulseops.dev/reset/def' },
      });
      expect(mockEmailsSend).not.toHaveBeenCalled();
    });

    it('sendVerificationEmail works when name is omitted', async () => {
      const result = await service.sendVerificationEmail({
        to: 'dave@example.com',
        verificationUrl: 'https://app.pulseops.dev/verify?token=def',
      });

      expect(result).toEqual({
        delivered: false,
        reason: 'No API key configured',
        preview: { verificationUrl: 'https://app.pulseops.dev/verify?token=def' },
      });
    });
  });

  // -----------------------------------------------------------------------
  // API key present – calls go through to the mock Resend
  // -----------------------------------------------------------------------
  describe('when RESEND_API_KEY is configured', () => {
    beforeEach(() => {
      mockResendApiKey = 're_test_xxxxxxxx';
      service = new EmailService();
    });

    it('sendVerificationEmail calls Resend and returns delivered:true', async () => {
      mockEmailsSend.mockResolvedValueOnce({ data: { id: 'email_1' } });

      const result = await service.sendVerificationEmail({
        to: 'alice@example.com',
        name: 'Alice',
        verificationUrl: 'https://app.pulseops.dev/verify?token=abc',
      });

      expect(result).toEqual({ delivered: true });
      expect(mockEmailsSend).toHaveBeenCalledTimes(1);
      expect(mockEmailsSend).toHaveBeenCalledWith({
        from: 'PulseOps <onboarding@pulseops.dev>',
        to: 'alice@example.com',
        subject: 'Verify your PulseOps workspace',
        html: expect.stringContaining('Hello Alice'),
      });
    });

    it('sendInvitationEmail calls Resend and returns delivered:true', async () => {
      mockEmailsSend.mockResolvedValueOnce({ data: { id: 'email_2' } });

      const result = await service.sendInvitationEmail({
        to: 'bob@example.com',
        name: 'Bob',
        organizationName: 'Acme Corp',
        temporaryPassword: 'TempPass123!',
        acceptUrl: 'https://app.pulseops.dev/invite/xyz',
      });

      expect(result).toEqual({ delivered: true });
      expect(mockEmailsSend).toHaveBeenCalledTimes(1);
      expect(mockEmailsSend).toHaveBeenCalledWith({
        from: 'PulseOps <onboarding@pulseops.dev>',
        to: 'bob@example.com',
        subject: "You're invited to Acme Corp on PulseOps",
        html: expect.stringContaining('Hello Bob'),
      });
    });

    it('sendPasswordResetEmail calls Resend and returns delivered:true', async () => {
      mockEmailsSend.mockResolvedValueOnce({ data: { id: 'email_3' } });

      const result = await service.sendPasswordResetEmail({
        to: 'carol@example.com',
        name: 'Carol',
        resetUrl: 'https://app.pulseops.dev/reset/def',
      });

      expect(result).toEqual({ delivered: true });
      expect(mockEmailsSend).toHaveBeenCalledTimes(1);
      expect(mockEmailsSend).toHaveBeenCalledWith({
        from: 'PulseOps <onboarding@pulseops.dev>',
        to: 'carol@example.com',
        subject: 'Reset your PulseOps password',
        html: expect.stringContaining('Hello Carol'),
      });
    });
  });

  // -----------------------------------------------------------------------
  // Name fallback edge cases
  // -----------------------------------------------------------------------
  describe('name fallback to "there"', () => {
    beforeEach(() => {
      mockResendApiKey = 're_test_xxxxxxxx';
      service = new EmailService();
    });

    it('uses "there" when name is null', async () => {
      mockEmailsSend.mockResolvedValueOnce({});

      await service.sendVerificationEmail({
        to: 'alice@example.com',
        name: null,
        verificationUrl: 'https://app.pulseops.dev/verify?token=abc',
      });

      expect(mockEmailsSend).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining('Hello there'),
        }),
      );
    });

    it('uses "there" when name is undefined', async () => {
      mockEmailsSend.mockResolvedValueOnce({});

      await service.sendVerificationEmail({
        to: 'bob@example.com',
        verificationUrl: 'https://app.pulseops.dev/verify?token=def',
      });

      expect(mockEmailsSend).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining('Hello there'),
        }),
      );
    });
  });

  // -----------------------------------------------------------------------
  // Error propagation
  // -----------------------------------------------------------------------
  describe('error handling', () => {
    beforeEach(() => {
      mockResendApiKey = 're_test_xxxxxxxx';
      service = new EmailService();
    });

    it('gracefully handles Resend API errors and returns reason', async () => {
      const apiError = new Error('Resend API error');
      mockEmailsSend.mockRejectedValueOnce(apiError);

      const result = await service.sendVerificationEmail({
        to: 'alice@example.com',
        verificationUrl: 'https://app.pulseops.dev/verify?token=abc',
      });

      expect(result).toEqual({ delivered: false, reason: 'Resend API error' });
    });
  });
});
