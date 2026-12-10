import nodemailer from "nodemailer";
import { buildRecoveryEmail } from "./recovery-email.template";
import { getAccessToken, invalidateAccessToken } from "./gmail-oauth.service";

const GMAIL_SEND_URL =
  "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export type GmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

function getSenderAddress() {
  const from =
    process.env.GMAIL_SENDER_EMAIL?.trim() || process.env.SMTP_USER?.trim();

  if (!from || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
    throw new Error(
      "GMAIL_SENDER_EMAIL o SMTP_USER no están configurados para Gmail API."
    );
  }

  return from;
}

async function buildRawMessage(message: GmailMessage) {
  const transporter = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: "unix",
  });

  const info = await transporter.sendMail({
    from: getSenderAddress(),
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });

  const raw = Buffer.isBuffer(info.message)
    ? info.message
    : Buffer.from(String(info.message));

  return raw.toString("base64url");
}

async function readErrorCode(response: Response) {
  try {
    const data = (await response.json()) as {
      error?: { status?: string };
    };
    if (typeof data?.error?.status === "string") return data.error.status;
  } catch {
    // The response body is optional; never expose it.
  }

  return `http_${response.status}`;
}

async function sendRawMessage(raw: string, allowRetry = true): Promise<void> {
  const accessToken = await getAccessToken();

  let response: Response;

  try {
    response = await fetch(GMAIL_SEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error("No fue posible contactar a Gmail API.");
  }

  if (response.ok) {
    const accepted = await response.json().catch(() => null) as { id?: unknown } | null;
    if (typeof accepted?.id !== "string" || !accepted.id.trim()) {
      throw new Error("Gmail API no confirmó el envío con un identificador de mensaje.");
    }
    console.info("[email.gmail] Envío aceptado por Gmail API.");
    return;
  }

  if (response.status === 401 && allowRetry) {
    invalidateAccessToken();
    return sendRawMessage(raw, false);
  }

  const reason = await readErrorCode(response);
  throw new Error(`Gmail API no aceptó el envío (${reason}).`);
}

export async function enviarMensajeGmail(message: GmailMessage) {
  await sendRawMessage(await buildRawMessage(message));
}

export async function enviarCodigoRecuperacionGmail(params: {
  to: string;
  code: string;
}) {
  const content = buildRecoveryEmail(params.code);
  const raw = await buildRawMessage({
    to: params.to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });

  await sendRawMessage(raw);
}
