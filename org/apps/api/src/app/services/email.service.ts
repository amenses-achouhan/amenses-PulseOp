import { Resend } from 'resend';
import { env } from '../config/env';

type EmailResult = {
  delivered: boolean;
  reason?: string;
  preview?: Record<string, string>;
};

export class EmailService {
  private resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

  async sendVerificationEmail(input: {
    to: string;
    name?: string | null;
    verificationUrl: string;
  }): Promise<EmailResult> {
    return this.send({
      to: input.to,
      subject: 'Verify your PulseOps workspace',
      html: `<p>Hello ${input.name ?? 'there'},</p><p>Verify your workspace email:</p><p><a href="${input.verificationUrl}">Verify email</a></p>`,
      preview: { verificationUrl: input.verificationUrl },
    });
  }

  async sendInvitationEmail(input: {
    to: string;
    name?: string | null;
    organizationName: string;
    temporaryPassword: string;
    acceptUrl: string;
  }): Promise<EmailResult> {
    return this.send({
      to: input.to,
      subject: `You're invited to ${input.organizationName} on PulseOps`,
      html: `<p>Hello ${input.name ?? 'there'},</p><p>You were invited to ${input.organizationName}.</p><p>Temporary password: <strong>${input.temporaryPassword}</strong></p><p><a href="${input.acceptUrl}">Accept invitation</a></p>`,
      preview: {
        acceptUrl: input.acceptUrl,
        temporaryPassword: input.temporaryPassword,
      },
    });
  }

  async sendPasswordResetEmail(input: {
    to: string;
    name?: string | null;
    resetUrl: string;
  }): Promise<EmailResult> {
    return this.send({
      to: input.to,
      subject: 'Reset your PulseOps password',
      html: `<p>Hello ${input.name ?? 'there'},</p><p>Reset your password:</p><p><a href="${input.resetUrl}">Reset password</a></p>`,
      preview: { resetUrl: input.resetUrl },
    });
  }

  private async send(input: {
    to: string;
    subject: string;
    html: string;
    preview: Record<string, string>;
  }): Promise<EmailResult> {
    if (!this.resend) {
      return { delivered: false, reason: 'No API key configured', preview: input.preview };
    }

    try {
      await this.resend.emails.send({
        from: env.EMAIL_FROM,
        to: input.to,
        subject: input.subject,
        html: input.html,
      });
      return { delivered: true };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown email error';
      console.warn(`[EmailService] Failed to send email: ${reason}`);
      return { delivered: false, reason };
    }
  }
}

export const emailService = new EmailService();
