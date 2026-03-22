import nodemailer, { Transporter } from 'nodemailer';

export class EmailService {
  private static transporter: Transporter | null = null;

  private static getTransporter(): Transporter {
    if (EmailService.transporter) {
      return EmailService.transporter;
    }

    const host = process.env.SMTP_HOST;
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (!host || !user || !pass) {
      throw new Error('SMTP configuration is incomplete. Required: SMTP_HOST, SMTP_USER, SMTP_PASS');
    }

    EmailService.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: {
        user,
        pass,
      },
    });

    return EmailService.transporter;
  }

  private static getAppUrl(): string {
    return process.env.APP_URL || 'http://localhost:3000';
  }

  private static getFromAddress(): string {
    const name = process.env.EMAIL_FROM_NAME || 'Continuum';
    const address = process.env.EMAIL_FROM_ADDRESS || process.env.SMTP_USER || 'noreply@continuum.app';
    return `"${name}" <${address}>`;
  }

  static async sendVerificationEmail(email: string, token: string): Promise<void> {
    const appUrl = EmailService.getAppUrl();
    const verificationUrl = `${appUrl}/verify-email?token=${token}`;

    const subject = 'Verify your Continuum email address';

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9fafb; padding: 40px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          <tr>
            <td style="background-color: #0f172a; padding: 32px 40px;">
              <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 700; letter-spacing: -0.5px;">Continuum</h1>
            </td>
          </tr>
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 20px; font-weight: 600;">Verify your email address</h2>
              <p style="margin: 0 0 24px 0; color: #475569; font-size: 16px; line-height: 1.6;">
                Thanks for signing up for Continuum! Please verify your email address by clicking the button below.
              </p>
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <a href="${verificationUrl}"
                       style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px; font-weight: 600;">
                      Verify Email Address
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 24px 0 0 0; color: #94a3b8; font-size: 14px; line-height: 1.6;">
                Or copy and paste this URL into your browser:<br />
                <a href="${verificationUrl}" style="color: #0ea5e9; word-break: break-all;">${verificationUrl}</a>
              </p>
              <p style="margin: 24px 0 0 0; color: #94a3b8; font-size: 14px; line-height: 1.6;">
                This link will expire in <strong>24 hours</strong>. If you did not create an account, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 40px; border-top: 1px solid #e2e8f0;">
              <p style="margin: 0; color: #94a3b8; font-size: 12px; line-height: 1.6;">
                &copy; ${new Date().getFullYear()} Continuum. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();

    const text = `
Verify your Continuum email address

Thanks for signing up for Continuum! Please verify your email address by visiting the following link:

${verificationUrl}

This link will expire in 24 hours.

If you did not create an account, you can safely ignore this email.

© ${new Date().getFullYear()} Continuum. All rights reserved.
    `.trim();

    if (process.env.NODE_ENV !== 'production') {
      console.log('─────────────────────────────────────────────────────────');
      console.log('[EmailService] sendVerificationEmail (non-production)');
      console.log(`  To:      ${email}`);
      console.log(`  Subject: ${subject}`);
      console.log(`  URL:     ${verificationUrl}`);
      console.log(`  Token:   ${token}`);
      console.log('─────────────────────────────────────────────────────────');
      return;
    }

    const transporter = EmailService.getTransporter();

    await transporter.sendMail({
      from: EmailService.getFromAddress(),
      to: email,
      subject,
      html,
      text,
    });
  }

  static async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const appUrl = EmailService.getAppUrl();
    const resetUrl = `${appUrl}/reset-password?token=${token}`;

    const subject = 'Reset your Continuum password';

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9fafb; padding: 40px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          <tr>
            <td style="background-color: #0f172a; padding: 32px 40px;">
              <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 700; letter-spacing: -0.5px;">Continuum</h1>
            </td>
          </tr>
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 20px; font-weight: 600;">Reset your password</h2>
              <p style="margin: 0 0 24px 0; color: #475569; font-size: 16px; line-height: 1.6;">
                We received a request to reset the password for your Continuum account. Click the button below to choose a new password.
              </p>
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <a href="${resetUrl}"
                       style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px; font-weight: 600;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 24px 0 0 0; color: #94a3b8; font-size: 14px; line-height: 1.6;">
                Or copy and paste this URL into your browser:<br />
                <a href="${resetUrl}" style="color: #0ea5e9; word-break: break-all;">${resetUrl}</a>
              </p>
              <p style="margin: 24px 0 0 0; color: #94a3b8; font-size: 14px; line-height: 1.6;">
                This link will expire in <strong>1 hour</strong>. If you did not request a password reset, you can safely ignore this email — your password will not be changed.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 40px; border-top: 1px solid #e2e8f0;">
              <p style="margin: 0; color: #94a3b8; font-size: 12px; line-height: 1.6;">
                &copy; ${new Date().getFullYear()} Continuum. All rights reserved.<br />
                If you're having trouble clicking the "Reset Password" button, copy and paste the URL above into your web browser.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();

    const text = `
Reset your Continuum password

We received a request to reset the password for your Continuum account. Visit the following link to choose a new password:

${resetUrl}

This link will expire in 1 hour.

If you did not request a password reset, you can safely ignore this email — your password will not be changed.

© ${new Date().getFullYear()} Continuum. All rights reserved.
    `.trim();

    if (process.env.NODE_ENV !== 'production') {
      console.log('─────────────────────────────────────────────────────────');
      console.log('[EmailService] sendPasswordResetEmail (non-production)');
      console.log(`  To:      ${email}`);
      console.log(`  Subject: ${subject}`);
      console.log(`  URL:     ${resetUrl}`);
      console.log(`  Token:   ${token}`);
      console.log('─────────────────────────────────────────────────────────');
      return;
    }

    const transporter = EmailService.getTransporter();

    await transporter.sendMail({
      from: EmailService.getFromAddress(),
      to: email,
      subject,
      html,
      text,
    });
  }

  /**
   * Resets the cached transporter — useful in tests to force re-initialisation.
   */
  static resetTransporter(): void {
    EmailService.transporter = null;
  }
}