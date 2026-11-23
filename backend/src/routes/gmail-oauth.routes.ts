import { Router, Request, Response } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import {
  buildAuthorizationUrl,
  createOAuthState,
  exchangeAuthorizationCode,
  getOAuthSetupKey,
  verifyOAuthState,
} from "../services/email/gmail-oauth.service";
import {
  hasEnvRefreshToken,
  isTokenStoreConfigured,
} from "../services/email/gmail-token-store";

const router = Router();
const STATE_COOKIE = "gmail_oauth_state";
const COOKIE_PATH = "/api/auth/google";

function safeEqual(left: string, right: string) {
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

function readCookie(req: Request, name: string) {
  const header = req.headers.cookie;
  if (!header) return undefined;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;

    const key = part.slice(0, separator).trim();
    if (key !== name) continue;

    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }

  return undefined;
}

function buildStateCookie(value: string, maxAgeSeconds: number) {
  const parts = [
    `${STATE_COOKIE}=${encodeURIComponent(value)}`,
    `Path=${COOKIE_PATH}`,
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];

  if (process.env.NODE_ENV === "production") parts.push("Secure");

  return parts.join("; ");
}

function sendPage(
  res: Response,
  status: number,
  title: string,
  message: string
) {
  res
    .status(status)
    .type("html")
    .send(
      `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${title}</title></head>` +
        `<body style="font-family:Arial,sans-serif;color:#0f172a;padding:32px;">` +
        `<h1 style="color:#003565;">${title}</h1><p>${message}</p></body></html>`
    );
}

router.get("/", (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");

  try {
    const setupKey = getOAuthSetupKey();
    const provided = typeof req.query.key === "string" ? req.query.key : "";

    if (!provided || !safeEqual(provided, setupKey)) {
      return sendPage(
        res,
        403,
        "No autorizado",
        "La clave de configuración no es válida."
      );
    }

    if (!hasEnvRefreshToken() && !isTokenStoreConfigured()) {
      return sendPage(
        res,
        503,
        "Gmail API no configurado",
        "Falta GMAIL_TOKEN_ENCRYPTION_KEY para guardar los tokens de forma segura."
      );
    }

    const state = createOAuthState();
    res.setHeader("Set-Cookie", buildStateCookie(state, 600));
    return res.redirect(302, buildAuthorizationUrl(state));
  } catch {
    return sendPage(
      res,
      503,
      "Gmail API no configurado",
      "Faltan variables de entorno para iniciar la autorización OAuth."
    );
  }
});

router.get("/callback", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Set-Cookie", buildStateCookie("", 0));

  try {
    if (typeof req.query.error === "string") {
      return sendPage(
        res,
        400,
        "Autorización cancelada",
        "Google no autorizó el acceso a la cuenta."
      );
    }

    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const cookieState = readCookie(req, STATE_COOKIE);

    if (!code || !verifyOAuthState(state, cookieState)) {
      return sendPage(
        res,
        400,
        "Solicitud inválida",
        "El state OAuth no es válido o la solicitud expiró. Inicie la vinculación nuevamente."
      );
    }

    await exchangeAuthorizationCode(code);

    return sendPage(
      res,
      200,
      "Gmail vinculado",
      "La cuenta de Gmail quedó vinculada correctamente. Ya puede cerrar esta ventana."
    );
  } catch (error) {
    const code = (error as Error & { code?: string }).code;

    console.warn("[gmail.oauth] No se pudo completar la vinculación", {
      reason: typeof code === "string" ? code : "unexpected",
    });

    return sendPage(
      res,
      502,
      "No fue posible vincular Gmail",
      "Google rechazó la autorización o no fue posible guardar los tokens. Revise la configuración del servidor."
    );
  }
});

export default router;
