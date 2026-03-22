import nodemailer from 'nodemailer';
import { config } from '../config';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EmailProvider {
  sendEmail(options: EmailOptions): Promise<void>;
}

// ─── Console Provider (development) ────────────────────────────────────────────

class ConsoleEmailProvider implements EmailProvider {
  async sendEmail(options: EmailOptions): Promise<void> {
    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📧  [EMAIL — Console Provider]');
    console.log('─────────────────────────────────────────────────────────');
    console.log(`To:      ${options.to}`);
    console.log(`From:    ${config.email.from}`);
    console.log(`Subject: ${options.subject}`);
    console.log('─────────────────────────────────────────────────────────');
    if (options.text) {
      console.log('[Text Body]');
      console.log(options.text);
    } else {
      // Strip HTML tags for readable console output
      const stripped = options.html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      console.log('[HTML Body (stripped)]');
      console.log(stripped);
    }
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
  }
}

// ─── SendGrid Provider ──────────────────────────────────────────────────────

class SendGridEmailProvider implements EmailProvider {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async sendEmail(options: EmailOptions): Promise<void> {
    const payload = {
      personalizations: [{ to: [{ email: options.to }] }],
      from: { email: config.email.from },
      subject: options.subject,
      content: [
        ...(options.text
          ? [{ type: 'text/plain', value: options.text }]
          : []),
        { type: 'text/html', value: options.html },
      ],
    };

    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '(unable to read body)');
      throw new Error(
        `SendGrid error: HTTP ${response.status} ${response.statusText} — ${body}`
      );
    }
  }
}

// ─── SMTP Provider ──────────────────────────────────────────────────────────

class SmtpEmailProvider implements EmailProvider {
  private transporter: nodemailer.Transporter;

  constructor() {
    if (!config.email.smtpHost) {
      throw new Error('SMTP_HOST is required when EMAIL_PROVIDER=smtp');
    }

    this.transporter = nodemailer.createTransport({
      host: config.email.smtpHost,
      port: config.email.smtpPort,
      secure: config.email.smtpPort === 465,
      auth:
        config.email.smtpUser && config.email.smtpPass
          ? {
              user: config.email.smtpUser,
              pass: config.email.smtpPass,
            }
          : undefined,
    });
  }

  async sendEmail(options: EmailOptions): Promise<void> {
    const mailOptions: nodemailer.SendMailOptions = {
      from: config.email.from,
      to: options.to,
      subject: options.subject,
      html: options.html,
      ...(options.text ? { text: options.text } : {}),
    };

    const info = await this.transporter.sendMail(mailOptions);
    console.log(`[EmailService] SMTP message sent: ${info.messageId}`);
  }
}

// ─── Factory ────────────────────────────────────────────────────────────────

function createProvider(): EmailProvider {
  const providerName = config.email.provider;

  switch (providerName) {
    case 'sendgrid': {
      if (!config.email.sendgridApiKey) {
        throw new Error('SENDGRID_API_KEY is required when EMAIL_PROVIDER=sendgrid');
      }
      return new SendGridEmailProvider(config.email.sendgridApiKey);
    }
    case 'smtp': {
      return new SmtpEmailProvider();
    }
    case 'console':
    default: {
      if (providerName !== 'console') {
        console.warn(
          `[EmailService] Unknown EMAIL_PROVIDER "${providerName}", falling back to console`
        );
      }
      return new ConsoleEmailProvider();
    }
  }
}

// ─── EmailService ────────────────────────────────────────────────────────────

export class EmailService {
  private provider: EmailProvider;

  constructor(provider?: EmailProvider) {
    this.provider = provider ?? createProvider();
  }

  // ─── Generic send ──────────────────────────────────────────────────────────

  async send(options: EmailOptions): Promise<void> {
    try {
      await this.provider.sendEmail(options);
    } catch (err) {
      // Log but do not crash the request — email failures should be observable
      // but not block the auth flow in all cases. The caller can choose to rethrow.
      console.error('[EmailService] Failed to send email:', err);
      throw err;
    }
  }

  // ─── Email Verification ────────────────────────────────────────────────────

  async sendVerificationEmail(to: string, rawToken: string): Promise<void> {
    const verifyUrl = `${config.appBaseUrl}/auth/verify-email?token=${rawToken}`;

    const html = buildVerificationEmailHtml(to, verifyUrl);
    const text = buildVerificationEmailText(verifyUrl);

    await this.send({
      to,
      subject: 'Verify your Continuum email address',
      html,
      text,
    });
  }

  // ─── Password Reset ────────────────────────────────────────────────────────

  async sendPasswordResetEmail(to: string, rawToken: string): Promise<void> {
    const resetUrl = `${config.appBaseUrl}/auth/reset-password?token=${rawToken}`;

    const html = buildPasswordResetEmailHtml(to, resetUrl);
    const text = buildPasswordResetEmailText(resetUrl);

    await this.send({
      to,
      subject: 'Reset your Continuum password',
      html,
      text,
    });
  }

  // ─── Welcome ───────────────────────────────────────────────────────────────

  async sendWelcomeEmail(to: string): Promise<void> {
    const html = buildWelcomeEmailHtml(to);
    const text = buildWelcomeEmailText();

    await this.send({
      to,
      subject: 'Welcome to Continuum!',
      html,
      text,
    });
  }
}

// ─── HTML Template Helpers ───────────────────────────────────────────────────

const EMAIL_BASE_COLOR = '#4F46E5';
const EMAIL_FONT = `font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;`;

function wrapInLayout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;${EMAIL_FONT}">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f5;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0"
               style="background:#ffffff;border-radius:8px;overflow:hidden;max-width:600px;width:100%;">
          <!-- Header -->
          <tr>
            <td style="background:${EMAIL_BASE_COLOR};padding:24px 40px;">
              <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">
                Continuum
              </h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              ${body}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:16px 40px 32px;border-top:1px solid #e5e7eb;">
              <p style="margin:0;color:#9ca3af;font-size:12px;line-height:1.5;">
                This email was sent by Continuum. If you did not request this,
                you can safely ignore it. &copy; ${new Date().getFullYear()} Continuum.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function primaryButton(href: string, label: string): string {
  return `<table cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
  <tr>
    <td style="border-radius:6px;background:${EMAIL_BASE_COLOR};">
      <a href="${escapeHtml(href)}"
         target="_blank"
         style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;border-radius:6px;">
        ${escapeHtml(label)}
      </a>
    </td>
  </tr>
</table>`;
}

function fallbackLink(href: string): string {
  return `<p style="color:#6b7280;font-size:13px;margin:8px 0 0;">
  Or copy and paste this link into your browser:<br/>
  <a href="${escapeHtml(href)}" style="color:${EMAIL_BASE_COLOR};word-break:break-all;">${escapeHtml(href)}</a>
</p>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ─── Verification Email ───────────────────────────────────────────────────────

function buildVerificationEmailHtml(to: string, verifyUrl: string): string {
  const body = `
    <h2 style="margin:0 0 8px;color:#111827;font-size:20px;font-weight:700;">Verify your email address</h2>
    <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6;">
      Thanks for signing up for Continuum! Please verify your email address to activate your account.
      This link expires in <strong>24 hours</strong>.
    </p>
    ${primaryButton(verifyUrl, 'Verify Email Address')}
    ${fallbackLink(verifyUrl)}
    <p style="color:#9ca3af;font-size:12px;margin:16px 0 0;">
      This link is valid for 24 hours and can only be used once.
    </p>`;

  return wrapInLayout('Verify your Continuum email', body);
}

function buildVerificationEmailText(verifyUrl: string): string {
  return [
    'Verify your Continuum email address',
    '',
    'Thanks for signing up for Continuum!',
    'Please verify your email address by visiting the link below.',
    'This link expires in 24 hours.',
    '',
    verifyUrl,
    '',
    'If you did not create a Continuum account, you can safely ignore this email.',
  ].join('\n');
}

// ─── Password Reset Email ─────────────────────────────────────────────────────

function buildPasswordResetEmailHtml(_to: string, resetUrl: string): string {
  const body = `
    <h2 style="margin:0 0 8px;color:#111827;font-size:20px;font-weight:700;">Reset your password</h2>
    <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6;">
      We received a request to reset the password for your Continuum account.
      Click the button below to choose a new password. This link expires in <strong>1 hour</strong>.
    </p>
    ${primaryButton(resetUrl, 'Reset Password')}
    ${fallbackLink(resetUrl)}
    <p style="color:#9ca3af;font-size:12px;margin:16px 0 0;">
      If you did not request a password reset, you can safely ignore this email.
      Your password will not be changed.
    </p>`;

  return wrapInLayout('Reset your Continuum password', body);
}

function buildPasswordResetEmailText(resetUrl: string): string {
  return [
    'Reset your Continuum password',
    '',
    'We received a request to reset the password for your Continuum account.',
    'Visit the link below to choose a new password. This link expires in 1 hour.',
    '',
    resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email.',
    'Your password will not be changed.',
  ].join('\n');
}

// ─── Welcome Email ────────────────────────────────────────────────────────────

function buildWelcomeEmailHtml(to: string): string {
  const dashboardUrl = `${config.appBaseUrl}/dashboard`;

  const body = `
    <h2 style="margin:0 0 8px;color:#111827;font-size:20px;font-weight:700;">Welcome to Continuum! 🎉</h2>
    <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6;">
      Hi there! Your email (<strong>${escapeHtml(to)}</strong>) has been verified and your
      Continuum account is ready to use.
    </p>
    <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6;">
      Get started by exploring the dashboard:
    </p>
    ${primaryButton(dashboardUrl, 'Go to Dashboard')}
    <p style="color:#9ca3af;font-size:12px;margin:16px 0 0;">
      You're on the <strong>Free</strong> tier. Upgrade anytime to unlock more features.
    </p>`;

  return wrapInLayout('Welcome to Continuum!', body);
}

function buildWelcomeEmailText(): string {
  const dashboardUrl = `${config.appBaseUrl}/dashboard`;
  return [
    'Welcome to Continuum!',
    '',
    'Your account is ready. Head to your dashboard to get started:',
    '',
    dashboardUrl,
    '',
    "You're on the Free tier. Upgrade anytime to unlock more features.",
  ].join('\n');
}

// ─── Singleton export ─────────────────────────────────────────────────────────

export const emailService = new EmailService();