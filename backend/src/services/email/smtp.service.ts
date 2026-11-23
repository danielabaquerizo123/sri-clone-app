import nodemailer from "nodemailer";
import { buildRecoveryEmail } from "./recovery-email.template";
import { buildVerificationEmail } from "./verification-email.template";

export function createSmtpTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = process.env;
  const port = Number(SMTP_PORT);
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(SMTP_USER) || ![465, 587].includes(port) || !["true", "false"].includes(SMTP_SECURE || "")) throw new Error("Configuración SMTP incompleta o inválida.");
  if ((port === 465) !== (SMTP_SECURE === "true")) throw new Error("Puerto y TLS SMTP incompatibles.");
  return nodemailer.createTransport({ host: SMTP_HOST, port, secure: SMTP_SECURE === "true", requireTLS: port === 587,
    auth: { user: SMTP_USER, pass: SMTP_PASS }, logger: false, debug: false,
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
  });
}

export async function verifySmtp() {
  const transport = createSmtpTransport();
  try { await transport.verify(); } finally { transport.close(); }
}

export async function enviarCodigoRecuperacion(params: { to: string; code: string }) {
  const transport = createSmtpTransport();
  const content = buildRecoveryEmail(params.code);
  try {
    const result = await transport.sendMail({ from: process.env.SMTP_USER, to: params.to,
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
    if (!result.accepted?.length || result.rejected?.length) throw new Error("Envío no aceptado.");
  } catch { throw new Error("No fue posible enviar el código de recuperación."); }
  finally { transport.close(); }
}

export async function enviarCorreoVerificacion(params: { to: string; razonSocial: string; verificationUrl: string }) {
  const transport = createSmtpTransport();
  const content = buildVerificationEmail(params.razonSocial, params.verificationUrl);
  try {
    const result = await transport.sendMail({ from: process.env.SMTP_USER, to: params.to,
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
    if (!result.accepted?.length || result.rejected?.length) throw new Error("Envío no aceptado.");
  } catch { throw new Error("No fue posible enviar el correo de verificación."); }
  finally { transport.close(); }
}
