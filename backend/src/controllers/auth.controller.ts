import { verifyRecoveryCaptcha } from "../services/recaptcha.service";
import { sendRecoveryCode, verifyRecoveryCode } from "../services/recovery-code.service";
import { consumeAuthLimit } from "../services/auth-rate-limit.service";
import { createHash } from "node:crypto";
import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ZodError } from "zod";
import { prisma } from "../lib/prisma";
import { calcularFechaExpiracion } from "../lib/acceso";
import {
  calcularVerificationExpires,
  construirUrlVerificacion,
  generarVerificationToken,
} from "../lib/email-verificacion";
import { normalizeRegistrationInput } from "../lib/registration-normalization";
import { loginSchema, registerSchema } from "../schemas/auth.schema";
import { enviarCorreoVerificacion } from "../services/email/email.service";


function requestId() {
  return `login-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isPrismaKnownError(error: unknown): error is { code: string; meta?: Record<string, unknown> } {
  return Boolean(error && typeof error === "object" && typeof (error as any).code === "string");
}

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET no está definido en el entorno.");
  }

  return secret;
};

export const login = async (req: Request, res: Response) => {
  const traceId = requestId();

  try {
    const { ruc, ciAdicional, clave } = loginSchema.parse(req.body);
    const loginLimit = await consumeAuthLimit("login", `${req.ip || "unknown"}:${ruc}`, 10);
    if (!loginLimit.allowed) { res.setHeader("Retry-After", String(Math.max(1, Math.ceil((loginLimit.windowEndsAt.getTime() - Date.now()) / 1000)))); return res.status(429).json({ message: "Demasiados intentos. Intente nuevamente más tarde." }); }

    const rucLimpio = ruc.trim();
    const ciAdicionalLimpio = ciAdicional?.trim();

    const contribuyente = ciAdicionalLimpio
      ? await prisma.contribuyente.findFirst({
          where: {
            ruc: rucLimpio,
            ciAdicional: ciAdicionalLimpio,
          },
        })
      : await prisma.contribuyente.findUnique({
          where: {
            ruc: rucLimpio,
          },
        });

    console.info("[auth.login]", {
      traceId,
      usuarioEncontrado: Boolean(contribuyente),
      activo: contribuyente?.activo ?? null,
      expirado: contribuyente ? new Date() > contribuyente.fechaExpiracion : null,
      tipoHash: contribuyente?.clave?.startsWith("$2") ? "bcrypt" : contribuyente?.clave ? "legacy" : "sin_clave",
    });

    if (!contribuyente) {
      return res.status(401).json({
        message: "Usuario o contraseña incorrectos.",
      });
    }

    if (!contribuyente.activo) {
      return res.status(403).json({
        message: "Su cuenta se encuentra desactivada.",
      });
    }

    if (new Date() > contribuyente.fechaExpiracion) {
      return res.status(403).json({
        message: "Usuario dado de baja por tiempo límite.",
      });
    }

    let claveValida = false;

    const pareceHashBcrypt =
      contribuyente.clave.startsWith("$2a$") ||
      contribuyente.clave.startsWith("$2b$") ||
      contribuyente.clave.startsWith("$2y$");

    if (pareceHashBcrypt) {
      claveValida = await bcrypt.compare(clave, contribuyente.clave);
    } else {
      claveValida = clave === contribuyente.clave;
    }

    console.info("[auth.login]", {
      traceId,
      comparacionPassword: claveValida,
    });

    if (!claveValida) {
      return res.status(401).json({
        message: "Usuario o contraseña incorrectos.",
      });
    }

    // Solo las cuentas nuevas (marcadas al registrarse) exigen verificar el
    // correo; las preexistentes conservan verificationRequired=false y entran
    // sin este control.
    if (contribuyente.verificationRequired && !contribuyente.emailVerified) {
      return res.status(403).json({
        code: "EMAIL_NOT_VERIFIED",
        message: "Debe verificar su correo electrónico antes de iniciar sesión.",
        ruc: contribuyente.ruc,
        email: contribuyente.email,
      });
    }

    const token = jwt.sign(
      {
        sessionVersion: contribuyente.sessionVersion,
        id: contribuyente.id,
        ruc: contribuyente.ruc,
        rol: contribuyente.rol,
        tipoContribuyente: contribuyente.tipoContribuyente,
      },
      getJwtSecret(),
      { expiresIn: "4h" }
    );

    return res.status(200).json({
      message: "Inicio de sesión correcto",
      token,
      user: {
        id: contribuyente.id,
        ruc: contribuyente.ruc,
        ciAdicional: contribuyente.ciAdicional,
        razonSocial: contribuyente.razonSocial,
        rol: contribuyente.rol,
        tipoContribuyente: contribuyente.tipoContribuyente,
        estadoTributario: contribuyente.estadoTributario,
        activo: contribuyente.activo,
        fechaExpiracion: contribuyente.fechaExpiracion,
        emailVerified: contribuyente.emailVerified,
        fotoPerfilUrl: contribuyente.fotoPerfilUrl,
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        message: "Datos inválidos para iniciar sesión.",
        issues: error.issues,
      });
    }

    if (isPrismaKnownError(error)) {
      console.error("[auth.login] Error de Prisma", {
        traceId,
        code: error.code,
        model: error.meta?.modelName,
        column: error.meta?.column,
      });

      return res.status(500).json({
        message: "No fue posible iniciar sesión en este momento.",
        requestId: traceId,
      });
    }

    console.error("[auth.login] Error inesperado", {
      traceId,
      message: error instanceof Error ? error.message : String(error),
    });

    return res.status(500).json({
      message: "No fue posible iniciar sesión en este momento.",
      requestId: traceId,
    });
  }
};

export const register = async (req: Request, res: Response) => {
  try {
    const input = registerSchema.parse(normalizeRegistrationInput(req.body));
    const identificacion = input.identificacion;
    const razonSocial = input.razonSocial;
    const email = input.email;
    const telefono = input.telefono;

    const existente = await prisma.contribuyente.findUnique({
      where: { ruc: identificacion },
      select: { id: true },
    });

    if (existente) {
      return res.status(409).json({
        message: "La identificación ingresada ya se encuentra registrada.",
        fieldErrors: {
          identificacion: "La identificación ya está registrada.",
        },
      });
    }

    const emailExistente = await prisma.contribuyente.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive",
        },
      },
      select: { id: true },
    });

    if (emailExistente) {
      return res.status(409).json({
        message: "Este correo ya está registrado.",
        fieldErrors: {
          email: "Este correo ya está registrado.",
        },
      });
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const fechaRegistro = new Date();
    const fechaExpiracion = calcularFechaExpiracion(fechaRegistro);
    const verificationToken = generarVerificationToken();
    const verificationExpires = calcularVerificationExpires(fechaRegistro);

    const contribuyente = await prisma.contribuyente.create({
      data: {
        ruc: identificacion,
        clave: passwordHash,
        razonSocial,
        tipoContribuyente: input.tipoContribuyente,
        rol: "CONTRIBUYENTE",
        estadoRuc: "ACTIVO",
        estadoTributario: "AL DÍA",
        activo: true,
        fechaExpiracion,
        email,
        emailVerified: false,
        verificationToken,
        verificationExpires,
        verificationRequired: true,
        celular: telefono,
        telefonoDomicilio: telefono,
        fechaRegistro,
        fechaInicioActividades: fechaRegistro,
        fechaActualizacion: fechaRegistro,
      },
      select: {
        id: true,
        ruc: true,
        razonSocial: true,
        tipoContribuyente: true,
        fechaExpiracion: true,
        email: true,
        verificationToken: true,
        celular: true,
        telefonoDomicilio: true,
      },
    });

    let verificationEmailSent = true;
    try {
      await enviarCorreoVerificacion({
        to: contribuyente.email!,
        razonSocial: contribuyente.razonSocial,
        verificationUrl: construirUrlVerificacion(contribuyente.verificationToken!),
      });
    } catch (emailError) {
      verificationEmailSent = false;
      console.error("[auth.register] No se pudo enviar el correo de verificación:", emailError instanceof Error ? emailError.message : emailError);
    }

    return res.status(201).json({
      ok: true,
      ...(verificationEmailSent ? {} : { warning: "VERIFICATION_EMAIL_NOT_SENT" }),
      message:
        "Registro creado correctamente. Revise su correo electrónico para verificar la cuenta antes de iniciar sesión.",
      usuario: {
        ruc: contribuyente.ruc,
        razonSocial: contribuyente.razonSocial,
        tipoContribuyente: contribuyente.tipoContribuyente,
        fechaExpiracion: contribuyente.fechaExpiracion,
        email: contribuyente.email,
        telefono: contribuyente.celular || contribuyente.telefonoDomicilio,
      },
    });
  } catch (error: any) {
    console.error("[auth.register] No se pudo completar el registro.");

    if (error?.issues?.length) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of error.issues) {
        const field = issue.path?.[0];
        if (typeof field === "string" && !fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }

      return res.status(400).json({
        message: error.issues[0].message || "Datos inválidos para el registro.",
        issues: error.issues,
        fieldErrors,
      });
    }

    return res.status(400).json({
      message: "Datos inválidos para el registro.",
    });
  }
};

export const resendVerification = async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  const rawIdentifier = String(req.body?.email || req.body?.ruc || "").trim();
  if (!rawIdentifier) {
    return res.status(400).json({
      message: "Ingrese el correo electrónico o RUC para reenviar la verificación.",
    });
  }
  try {
    const [ip, account] = await Promise.all([
      consumeAuthLimit("verification-resend-ip", req.ip || "unknown", 15),
      consumeAuthLimit("verification-resend-id", rawIdentifier.toLowerCase(), 5),
    ]);
    if (!ip.allowed || !account.allowed) {
      res.setHeader("Retry-After", "900");
      return res.status(429).json({ message: "Demasiadas solicitudes. Intente nuevamente más tarde." });
    }
  } catch {
    return res.status(503).json({ message: "No fue posible procesar la solicitud. Intente nuevamente." });
  }

  try {
    const esCorreo = rawIdentifier.includes("@");
    const contribuyente = await prisma.contribuyente.findFirst({
      where: esCorreo
        ? { email: { equals: rawIdentifier, mode: "insensitive" } }
        : { ruc: rawIdentifier },
      select: {
        id: true,
        email: true,
        razonSocial: true,
        emailVerified: true,
        verificationRequired: true,
      },
    });

    const pendienteNoEncontrada = {
      message: "No se encontró una cuenta pendiente de verificación.",
    };

    if (!contribuyente) return res.status(404).json(pendienteNoEncontrada);
    if (contribuyente.emailVerified) {
      return res.status(409).json({
        message: "Este correo ya se encuentra verificado. Puede iniciar sesión.",
      });
    }
    // Cuentas anteriores a la verificación obligatoria: no se les crea un token
    // pendiente para no bloquear su acceso.
    if (!contribuyente.verificationRequired || !contribuyente.email) {
      return res.status(404).json(pendienteNoEncontrada);
    }

    const fechaActual = new Date();
    const verificationToken = generarVerificationToken();
    const verificationExpires = calcularVerificationExpires(fechaActual);

    const actualizado = await prisma.contribuyente.update({
      where: { id: contribuyente.id },
      data: { verificationToken, verificationExpires, fechaActualizacion: fechaActual },
      select: { email: true, razonSocial: true, verificationToken: true },
    });

    await enviarCorreoVerificacion({
      to: actualizado.email!,
      razonSocial: actualizado.razonSocial,
      verificationUrl: construirUrlVerificacion(actualizado.verificationToken!),
    });

    return res.json({
      ok: true,
      message: "Correo de verificación reenviado correctamente.",
    });
  } catch (error) {
    console.error("[auth.resendVerification] No se pudo reenviar el correo:", error instanceof Error ? error.message : error);
    return res.status(500).json({
      message: "No se pudo reenviar el correo de verificación. Intente nuevamente.",
    });
  }
};

export const verifyEmail = async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  const token = String(req.query.token || "").trim();
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).json({ message: "El enlace de verificación no es válido." });
  }
  try {
    const contribuyente = await prisma.contribuyente.findFirst({
      where: { verificationToken: token },
      select: { id: true, ruc: true, verificationExpires: true },
    });

    if (!contribuyente) {
      return res.status(400).json({
        message: "El enlace de verificación no es válido o ya fue utilizado.",
      });
    }

    if (contribuyente.verificationExpires && new Date() > contribuyente.verificationExpires) {
      return res.status(400).json({
        message: "El enlace de verificación ha vencido. Solicite un reenvío para iniciar sesión.",
      });
    }

    const resultado = await prisma.contribuyente.updateMany({
      where: { id: contribuyente.id, verificationToken: token },
      data: {
        emailVerified: true,
        verificationRequired: false,
        verificationToken: null,
        verificationExpires: null,
        fechaActualizacion: new Date(),
      },
    });

    if (resultado.count !== 1) {
      return res.status(400).json({
        message: "El enlace de verificación no es válido o ya fue utilizado.",
      });
    }

    return res.json({
      ok: true,
      message: "Correo verificado correctamente. Ya puede iniciar sesión.",
      ruc: contribuyente.ruc,
    });
  } catch (error) {
    console.error("[auth.verifyEmail] No se pudo verificar el correo:", error instanceof Error ? error.message : error);
    return res.status(500).json({ message: "No se pudo verificar el correo electrónico." });
  }
};

const hashResetToken = (token: string) => createHash("sha256").update(token).digest("hex");
const validResetToken = (token: unknown): token is string => typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
const invalidLink = "El enlace de recuperación no es válido, ha vencido o ya fue utilizado. Solicite uno nuevo.";

export const forgotPassword = async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  const identifier = typeof req.body?.identificacion === "string" ? req.body.identificacion.trim() : "";
  if (!/^(\d{10}|\d{13})$/.test(identifier)) return res.status(400).json({ message: "Ingrese una cédula o RUC válido." });
  try { const [ip, account] = await Promise.all([consumeAuthLimit("recovery-send-ip", req.ip || "unknown", 20), consumeAuthLimit("recovery-send-id", identifier, 5)]); if (!ip.allowed || !account.allowed) { res.setHeader("Retry-After", "900"); return res.status(202).json({ ok: true, message: "Si los datos corresponden a una cuenta recuperable, recibirá instrucciones por correo." }); } } catch { return res.status(503).json({ message: "No fue posible procesar la solicitud. Intente nuevamente." }); }
  if (!await verifyRecoveryCaptcha(req)) return res.status(403).json({ message: "Complete la verificación reCAPTCHA. Si no está disponible, contacte al administrador." });
  try {
    await sendRecoveryCode(identifier);
  } catch {
    // Do not reveal whether the account exists, has email, is on cooldown, or
    // whether the mail provider accepted the request.
  }
  return res.status(202).json({ ok: true, message: "Si los datos corresponden a una cuenta recuperable, recibirá instrucciones por correo." });
};

export const confirmRecoveryCode = async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  const identifier = typeof req.body?.identificacion === "string" ? req.body.identificacion.trim() : "";
  if (!/^(\d{10}|\d{13})$/.test(identifier)) return res.status(400).json({ message: "Ingrese una cédula o RUC válido." });
  try { const [ip, account] = await Promise.all([consumeAuthLimit("recovery-verify-ip", req.ip || "unknown", 30), consumeAuthLimit("recovery-verify-id", identifier, 5)]); if (!ip.allowed || !account.allowed) { res.setHeader("Retry-After", "900"); return res.status(429).json({ message: "Demasiados intentos. Solicite un nuevo código más tarde." }); } } catch { return res.status(503).json({ message: "No fue posible procesar la solicitud. Intente nuevamente." }); }
  try {
    const token = await verifyRecoveryCode(identifier, req.body?.code);
    if (!token) return res.status(400).json({ message: "Código incorrecto, vencido o utilizado. Solicite uno nuevo si agotó los cinco intentos." });
    return res.json({ ok: true, token });
  } catch { return res.status(503).json({ message: "No se pudo verificar el código. Intente nuevamente." }); }
};

export const inspectResetLink = async (req: Request, res: Response) => {
  const identifier = req.body?.identificacion ?? req.body?.ruc;
  if (identifier !== undefined && (typeof identifier !== "string" || !/^(\d{10}|\d{13})$/.test(identifier.trim()))) return res.status(400).json({ message: "Ingrese una cédula o RUC válido." });
  res.setHeader("Cache-Control", "no-store");
  if (!validResetToken(req.body?.token)) return res.status(400).json({ message: invalidLink });
  try {
    const account = await prisma.contribuyente.findFirst({
      where: { resetToken: hashResetToken(req.body.token), resetTokenExpires: { gt: new Date() }, ...(identifier === undefined ? {} : { ruc: identifier.trim() }) },
      select: { razonSocial: true, ruc: true },
    });
    if (!account) return res.status(400).json({ message: invalidLink });
    return res.json({ user: account });
  } catch { return res.status(503).json({ message: "No se pudo verificar el enlace. Intente nuevamente." }); }
};

export const resetPassword = async (req: Request, res: Response) => {
  const identifier = req.body?.identificacion ?? req.body?.ruc;
  if (identifier !== undefined && (typeof identifier !== "string" || !/^(\d{10}|\d{13})$/.test(identifier.trim()))) return res.status(400).json({ message: "Ingrese una cédula o RUC válido." });
  res.setHeader("Cache-Control", "no-store");
  const { token, nuevaClave, confirmarNuevaClave } = req.body || {};
  if (!validResetToken(token)) return res.status(400).json({ message: invalidLink });
  if (typeof nuevaClave !== "string" || typeof confirmarNuevaClave !== "string" || !nuevaClave || !confirmarNuevaClave) return res.status(400).json({ message: "Complete ambos campos de contraseña." });
  if (typeof nuevaClave !== "string" || nuevaClave.length < 8 || Buffer.byteLength(nuevaClave, "utf8") > 72) return res.status(400).json({ message: "La contraseña debe tener mínimo 8 caracteres y máximo 72 bytes." });
  if (nuevaClave !== confirmarNuevaClave) return res.status(400).json({ message: "Las contraseñas no coinciden." });
  try {
    const digest = hashResetToken(token);
    const account = await prisma.contribuyente.findFirst({ where: { resetToken: digest, resetTokenExpires: { gt: new Date() }, ...(identifier === undefined ? {} : { ruc: identifier.trim() }) }, select: { id: true } });
    if (!account) return res.status(400).json({ message: invalidLink });
    const passwordHash = await bcrypt.hash(nuevaClave, 12);
    // Conditional update consumes the token atomically, including concurrent submissions.
    const result = await prisma.contribuyente.updateMany({
      where: { id: account.id, resetToken: digest, resetTokenExpires: { gt: new Date() } },
      data: { clave: passwordHash, resetToken: null, resetTokenExpires: null, sessionVersion: { increment: 1 } },
    });
    if (result.count !== 1) return res.status(400).json({ message: invalidLink });
    return res.json({ ok: true, message: "Contraseña actualizada correctamente" });
  } catch {
    console.error("[auth.reset] No se pudo actualizar la contraseña.");
    return res.status(500).json({ message: "No se pudo actualizar la contraseña. Intente nuevamente." });
  }
};

// Compatibility is independent of account age; reset authority requires a valid token.
export const findAccountForRecovery = async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  const identifier = typeof req.body?.identificacion === "string" ? req.body.identificacion.trim() : (typeof req.body?.ruc === "string" ? req.body.ruc.trim() : "");
  if (!/^(\d{10}|\d{13})$/.test(identifier)) {
    return res.status(400).json({ message: "Ingrese una cédula o RUC válido." });
  }
  const generic = { ok: true, account: { ruc: identifier, razonSocial: "" }, compatible: true, canReset: false, hasEmail: true, requiresAuthorization: true };
  if (!validResetToken(req.body?.token)) return res.status(200).json(generic);
  try {
    const account = await prisma.contribuyente.findFirst({
      where: { ruc: identifier, resetToken: hashResetToken(req.body.token), resetTokenExpires: { gt: new Date() } },
      select: { ruc: true, razonSocial: true },
    });
    if (!account) return res.status(200).json(generic);
    return res.status(200).json({ ok: true, account, compatible: true, canReset: true, hasEmail: true, requiresAuthorization: false });
  } catch {
    return res.status(200).json(generic);
  }
};


// Keep the existing route exports while sharing one token-based implementation.
export const verifyRecoveryOwnership = inspectResetLink;
export const resetPasswordDirect = resetPassword;
