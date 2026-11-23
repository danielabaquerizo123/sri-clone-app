import { enviarCodigoRecuperacion as enviarCodigoRecuperacionSmtp } from "./smtp.service";
import { enviarCorreoVerificacion as enviarCorreoVerificacionSmtp } from "./smtp.service";
import {
  enviarCodigoRecuperacionGmail,
  enviarMensajeGmail,
} from "./gmail-api.service";
import { buildVerificationEmail } from "./verification-email.template";

export type EmailProvider = "smtp" | "gmail_api";

export function getEmailProvider(): EmailProvider {
  const value = (process.env.EMAIL_PROVIDER || "smtp").trim().toLowerCase();

  if (value === "smtp" || value === "gmail_api") return value;

  throw new Error(
    'EMAIL_PROVIDER inválido. Valores permitidos: "smtp" o "gmail_api".'
  );
}

export async function enviarCodigoRecuperacion(params: {
  to: string;
  code: string;
}) {
  return getEmailProvider() === "gmail_api"
    ? enviarCodigoRecuperacionGmail(params)
    : enviarCodigoRecuperacionSmtp(params);
}

export async function enviarCorreoVerificacion(params: {
  to: string;
  razonSocial: string;
  verificationUrl: string;
}) {
  if (getEmailProvider() !== "gmail_api") {
    return enviarCorreoVerificacionSmtp(params);
  }

  const content = buildVerificationEmail(params.razonSocial, params.verificationUrl);
  return enviarMensajeGmail({
    to: params.to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
}
