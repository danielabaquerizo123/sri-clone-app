import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "../lib/prisma";
import { enviarCodigoRecuperacion } from "./email/email.service";

const FIVE_MINUTES = 5 * 60 * 1000;
function codeHash(accountId: string, nonce: string, code: string) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Configuración de recuperación incompleta.");
  return createHmac("sha256", secret).update("recovery-code:" + accountId + ":" + nonce + ":" + code).digest("hex");
}
export async function sendRecoveryCode(identifier: string) {
  const account = await prisma.contribuyente.findUnique({ where: { ruc: identifier }, select: { id: true, email: true, resetToken: true, resetTokenExpires: true } });
  if (!account) return "missing" as const;
  if (!account.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email)) return "no-email" as const;
  const now = Date.now();
  if (account.resetToken?.startsWith("otp") && account.resetTokenExpires && account.resetTokenExpires.getTime() - now > FIVE_MINUTES - 60000) return "cooldown" as const;
  const code = randomInt(0, 1000000).toString().padStart(6, "0");
  const nonce = randomBytes(16).toString("hex");
  const active = ["otp", nonce, codeHash(account.id, nonce, code), "0"].join(":");
  const pending = active.replace(/^otp:/, "otp-pending:");
  // Compare-and-set prevents parallel sends and invalidates previous authorizations.
  const claimed = await prisma.contribuyente.updateMany({ where: { id: account.id, email: account.email, resetToken: account.resetToken, resetTokenExpires: account.resetTokenExpires }, data: { resetToken: pending, resetTokenExpires: new Date(now + FIVE_MINUTES) } });
  if (claimed.count !== 1) return "cooldown" as const;
  try {
    await enviarCodigoRecuperacion({ to: account.email, code });
    const activated = await prisma.contribuyente.updateMany({ where: { id: account.id, email: account.email, resetToken: pending, resetTokenExpires: { gt: new Date() } }, data: { resetToken: active } });
    if (activated.count !== 1) throw new Error("Solicitud reemplazada.");
    return "sent" as const;
  } catch {
    await prisma.contribuyente.updateMany({ where: { id: account.id, resetToken: pending }, data: { resetToken: null, resetTokenExpires: null } });
    throw new Error("No fue posible enviar el código. Intente nuevamente.");
  }
}

export async function verifyRecoveryCode(identifier: string, code: unknown) {
  const account = await prisma.contribuyente.findUnique({ where: { ruc: identifier }, select: { id: true, resetToken: true, resetTokenExpires: true } });
  if (!account?.resetToken || !account.resetTokenExpires || account.resetTokenExpires <= new Date()) return null;
  const match = /^otp:([a-f0-9]{32}):([a-f0-9]{64}):([0-5])$/.exec(account.resetToken);
  if (!match || Number(match[3]) >= 5) return null;
  const valid = typeof code === "string" && /^\d{6}$/.test(code) && timingSafeEqual(Buffer.from(match[2], "hex"), Buffer.from(codeHash(account.id, match[1], code), "hex"));
  const where = { id: account.id, resetToken: account.resetToken, resetTokenExpires: { gt: new Date() } };
  if (!valid) {
    await prisma.contribuyente.updateMany({ where, data: { resetToken: ["otp", match[1], match[2], Number(match[3]) + 1].join(":") } });
    return null;
  }
  const token = randomBytes(32).toString("hex");
  const result = await prisma.contribuyente.updateMany({ where, data: { resetToken: createHash("sha256").update(token).digest("hex"), resetTokenExpires: new Date(Date.now() + 10 * 60 * 1000) } });
  return result.count === 1 ? token : null;
}
