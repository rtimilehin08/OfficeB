import nodemailer from "nodemailer";

export function hasEmail(): boolean {
  return Boolean(process.env.GMAIL_ADDRESS?.trim() && process.env.GMAIL_APP_PASSWORD?.trim());
}

export interface Email {
  subject: string;
  html: string;
  text: string;
}

/** Sends from your Gmail to yourself. The recipient is never taken from a request. */
export async function sendEmailToOwner(email: Email): Promise<void> {
  const user = process.env.GMAIL_ADDRESS?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (!user || !pass) throw new Error("Add GMAIL_ADDRESS and GMAIL_APP_PASSWORD in your hosting settings.");
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  await transport.sendMail({ from: `Portfolio Mentor <${user}>`, to: user, ...email });
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
