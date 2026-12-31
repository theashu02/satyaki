function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildMagicLinkEmail({ url, host }: { url: string; host: string }) {
  const safeUrl = escapeHtml(url);
  const safeHost = escapeHtml(host);

  return {
    subject: "Sign in to Satyaki",
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background:#faf9f9;color:#1f1f1f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:460px;margin:0 auto;background:#ffffff;border:1px solid #e3e3e3;border-radius:12px;padding:32px;">
      <tr>
        <td>
          <h1 style="margin:0 0 12px;font-size:22px;font-weight:600;letter-spacing:-0.01em;">Sign in to Satyaki</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#444746;">
            Use the button below to sign in to <strong>${safeHost}</strong>. This single-use link expires in 15 minutes.
          </p>
          <a href="${safeUrl}" style="display:inline-block;padding:11px 22px;border-radius:8px;background:#1f1f1f;color:#ffffff;font-size:14px;font-weight:500;text-decoration:none;">
            Sign in to Satyaki
          </a>
          <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#5f6368;">
            If you didn&apos;t request this email, you can safely ignore it.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`,
    text: `Sign in to Satyaki (${host}):\n${url}\n\nThis single-use link expires in 15 minutes. If you didn't request this email, ignore it.`,
  };
}
