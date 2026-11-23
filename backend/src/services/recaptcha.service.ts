import { Request } from "express";

// Missing keys are allowed only for direct loopback development, never public traffic.
export async function verifyRecoveryCaptcha(req: Request): Promise<boolean> {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  const hosts = (process.env.RECAPTCHA_ALLOWED_HOSTNAMES || "").split(",").map(h => h.trim()).filter(Boolean);
  if (!secret) {
    const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
    const localHost = ["localhost", "127.0.0.1", "[::1]", "::1"];
    try {
      return process.env.NODE_ENV === "development" && local.includes(req.socket.remoteAddress || "") && localHost.includes(req.hostname) && !req.get("x-forwarded-for") && !req.get("forwarded") && !req.get("x-forwarded-host") && (!req.get("origin") || localHost.includes(new URL(req.get("origin")!).hostname));
    } catch { return false; }
  }
  const token = req.body?.captchaToken;
  if (!hosts.length || typeof token !== "string" || !token || token.length > 8192) return false;
  try {
    const response = await fetch("https://www.google.com/recaptcha/api/siteverify", { method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token, remoteip: req.socket.remoteAddress || "" }), signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return false;
    const data = await response.json() as { success?: boolean; hostname?: string; challenge_ts?: string; "error-codes"?: string[] };
    const age = Date.now() - Date.parse(data.challenge_ts || "");
    return data.success === true && !data["error-codes"]?.length && hosts.includes(data.hostname || "") && Number.isFinite(age) && age >= -30000 && age <= 120000;
  } catch { return false; }
}
