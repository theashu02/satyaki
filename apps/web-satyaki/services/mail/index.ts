import "server-only";

import { buildMagicLinkEmail } from "@/services/mail/templates";
import { sendMail } from "@/services/mail/transporter";

export { sendMail, type SendMailInput } from "@/services/mail/transporter";

export async function sendMagicLinkEmail({
  identifier,
  url,
}: {
  identifier: string;
  url: string;
}) {
  const { host } = new URL(url);
  const template = buildMagicLinkEmail({ url, host });

  try {
    await sendMail({ to: identifier, ...template });
  } catch (error) {
    const code = (error as { code?: string }).code;
    const responseCode = (error as { responseCode?: number }).responseCode;
    console.error(
      "[mail] delivery failed:",
      ...(code ? [`code=${code}`] : []),
      ...(responseCode ? [`status=${responseCode}`] : []),
      error instanceof Error ? error.message : "unknown error",
    );
    throw error;
  }
}
