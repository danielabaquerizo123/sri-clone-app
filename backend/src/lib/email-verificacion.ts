import crypto from "crypto";

export const HORAS_EXPIRACION_VERIFICACION = 24;
export const HORAS_EXPIRACION_RESET_PASSWORD = 1;

const HOSTS_LOCALES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
]);

const parsearUrlPublica = (valor?: string | null) => {
  if (!valor) return null;

  try {
    const url = new URL(valor.trim());

    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (HOSTS_LOCALES.has(url.hostname.toLowerCase())) return null;

    return url;
  } catch {
    return null;
  }
};

const resolverUrlBaseVerificacion = () => {
  const production = process.env.NODE_ENV === "production";
  const value = [process.env.PUBLIC_APP_URL, process.env.APP_URL, process.env.FRONTEND_URL]
    .find((candidate) => candidate?.trim());
  if (value) {
    const url = production ? parsearUrlPublica(value) : new URL(value);
    if (!url || (production && url.protocol !== "https:") || url.username || url.password) {
      throw new Error("Configure una URL HTTPS pública para la verificación.");
    }
    return url;
  }
  if (!production) return new URL("http://localhost:5173");
  throw new Error("No se configuró la URL pública de verificación.");
};

export const generarVerificationToken = () =>
  crypto.randomBytes(32).toString("hex");

export const generarResetToken = () =>
  crypto.randomBytes(32).toString("hex");

export const calcularVerificationExpires = (fechaBase = new Date()) => {
  const fechaExpiracion = new Date(fechaBase);
  fechaExpiracion.setHours(
    fechaExpiracion.getHours() + HORAS_EXPIRACION_VERIFICACION
  );
  return fechaExpiracion;
};

export const calcularResetTokenExpires = (fechaBase = new Date()) => {
  const fechaExpiracion = new Date(fechaBase);
  fechaExpiracion.setHours(
    fechaExpiracion.getHours() + HORAS_EXPIRACION_RESET_PASSWORD
  );
  return fechaExpiracion;
};

export const construirUrlVerificacion = (token: string) => {
  const url = new URL(resolverUrlBaseVerificacion().toString());
  url.search = "";
  url.hash = "";
  url.searchParams.set("verifyEmailToken", token);
  return url.toString();
};

export const construirUrlResetPassword = (token: string) => {
  const appUrl = process.env.FRONTEND_URL || process.env.APP_URL || "http://localhost:5173";
  const url = new URL(appUrl);
  url.pathname = "/reset-password";
  url.search = "";
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
};
