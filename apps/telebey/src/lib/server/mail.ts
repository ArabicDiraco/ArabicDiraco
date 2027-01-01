import nodemailer, { type Transporter } from 'nodemailer';

let transport: Transporter | null = null;

/** Email is on once SMTP_URL (smtps://user:password@host) and MAIL_FROM are set. Works with any email service. */
export const mailOn = () => !!process.env.SMTP_URL?.trim() && !!process.env.MAIL_FROM?.trim();

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  transport ??= nodemailer.createTransport(process.env.SMTP_URL!.trim());
  await transport.sendMail({ from: process.env.MAIL_FROM!.trim(), to: { name: '', address: to }, subject, text });
}
