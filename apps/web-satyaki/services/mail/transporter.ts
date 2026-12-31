import "server-only";

import nodemailer, { type Transporter } from "nodemailer";
import { getSmtpEnv } from "@/lib/env";

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const globalForMail = globalThis as typeof globalThis & {
  __satyakiMailer?: Transporter;
};

function getTransporter(): { transporter: Transporter; from: string } {
  const { host, port, secure, user, pass, from } = getSmtpEnv();

  if (!globalForMail.__satyakiMailer) {
    globalForMail.__satyakiMailer = nodemailer.createTransport({
      host,
      port,
      secure,
      pool: true,
      maxConnections: 3,
      maxMessages: 100,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth: { user, pass },
    });
  }

  return { transporter: globalForMail.__satyakiMailer, from };
}

export async function sendMail({ to, subject, html, text }: SendMailInput): Promise<void> {
  const { transporter, from } = getTransporter();
  const result = await transporter.sendMail({ from, to, subject, html, text });

  if (result.rejected?.length) {
    throw new Error("SMTP server rejected recipient");
  }
}
