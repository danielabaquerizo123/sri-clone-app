import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import {
  clearGmailTokens,
  hasEnvRefreshToken,
  loadGmailTokens,
  saveGmailTokens,
  type GmailTokens,
} from "./gmail-token-store";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const STATE_MAX_AGE_MS = 10 * 60 * 1000;

type OAuthClientConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
};

type AccessTokenCache = {
  token: string;
  expiresAt: number;
};

let accessTokenCache: AccessTokenCache | null = null;
let refreshInFlight: Promise<string> | null = null;

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} no está configurada.`);
  return value;
}

function getStateSecret() {
  return (
    process.env.GMAIL_OAUTH_STATE_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    ""
  );
}

export function getOAuthClientConfig(): OAuthClientConfig {
  const redirectUri = requiredEnv("GOOGLE_REDIRECT_URI");

  try {
    const parsed = new URL(redirectUri);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("protocolo inválido");
    }
  } catch {
    throw new Error("GOOGLE_REDIRECT_URI no es una URL válida.");
  }

  return {
    clientId: requiredEnv("GOOGLE_CLIENT_ID"),
    clientSecret: requiredEnv("GOOGLE_CLIENT_SECRET"),
    redirectUri,
  };
}

export function getOAuthSetupKey() {
  return requiredEnv("GMAIL_OAUTH_SETUP_KEY");
}

export function createOAuthState() {
  const secret = getStateSecret();
  if (!secret) throw new Error("No hay secreto configurado para firmar el state OAuth.");

  const nonce = randomBytes(24).toString("base64url");
  const issuedAt = Date.now().toString(36);
  const payload = `${nonce}.${issuedAt}`;
  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export function verifyOAuthState(state: unknown, cookieState: unknown) {
  if (typeof state !== "string" || typeof cookieState !== "string") return false;
  if (!state || state !== cookieState) return false;

  const parts = state.split(".");
  if (parts.length !== 3) return false;

  const [nonce, issuedAtRaw, signature] = parts;
  if (!nonce || !issuedAtRaw || !signature) return false;

  const secret = getStateSecret();
  if (!secret) return false;

  const expected = createHmac("sha256", secret)
    .update(`${nonce}.${issuedAtRaw}`)
    .digest();
  const provided = Buffer.from(signature, "base64url");

  if (provided.length !== expected.length) return false;
  if (!timingSafeEqual(provided, expected)) return false;

  const issuedAt = Number.parseInt(issuedAtRaw, 36);
  if (!Number.isFinite(issuedAt)) return false;

  const age = Date.now() - issuedAt;
  return age >= 0 && age <= STATE_MAX_AGE_MS;
}

export function buildAuthorizationUrl(state: string) {
  const config = getOAuthClientConfig();
  const url = new URL(GOOGLE_AUTH_URL);

  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GMAIL_SEND_SCOPE);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", state);

  return url.toString();
}

async function requestToken(body: Record<string, string>): Promise<TokenResponse> {
  let response: Response;

  try {
    response = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error("No fue posible contactar a Google para obtener el token.");
  }

  const text = await response.text();
  let data: TokenResponse = {};

  try {
    data = text ? (JSON.parse(text) as TokenResponse) : {};
  } catch {
    data = {};
  }

  if (!response.ok || !data.access_token) {
    const reason =
      typeof data.error === "string" ? data.error : `http_${response.status}`;
    const error = new Error(
      `Google OAuth rechazó la solicitud (${reason}).`
    ) as Error & { code?: string };
    error.code = reason;
    throw error;
  }

  return data;
}

function tokensFromResponse(
  data: TokenResponse,
  refreshToken: string,
  previous?: GmailTokens | null
): GmailTokens {
  const expiresIn = Number(data.expires_in);
  const lifetimeSeconds = Number.isFinite(expiresIn) ? expiresIn : 3600;

  return {
    ...(previous || {}),
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshToken,
    expiry_date: Date.now() + lifetimeSeconds * 1000,
    scope: data.scope || previous?.scope,
    token_type: data.token_type || previous?.token_type,
  };
}

export async function exchangeAuthorizationCode(code: string) {
  const config = getOAuthClientConfig();
  const data = await requestToken({
    grant_type: "authorization_code",
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
  });

  if (!data.refresh_token) {
    throw new Error(
      "Google no devolvió un refresh token. Verifique access_type=offline y prompt=consent."
    );
  }

  const tokens = tokensFromResponse(data, data.refresh_token);

  if (hasEnvRefreshToken()) {
    accessTokenCache = {
      token: data.access_token!,
      expiresAt: tokens.expiry_date!,
    };
  } else {
    await saveGmailTokens(tokens);
  }

  return tokens;
}

async function refreshAccessToken(): Promise<string> {
  const envRefreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
  const storedTokens = envRefreshToken ? null : await loadGmailTokens();
  const refreshToken = envRefreshToken || storedTokens?.refresh_token;

  if (!refreshToken) {
    throw new Error(
      "Gmail API no está vinculado. Complete la autorización OAuth o configure GOOGLE_REFRESH_TOKEN."
    );
  }

  const config = getOAuthClientConfig();

  try {
    const data = await requestToken({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    });

    const tokens = tokensFromResponse(data, refreshToken, storedTokens);

    if (!envRefreshToken) {
      await saveGmailTokens(tokens);
    }

    accessTokenCache = {
      token: data.access_token!,
      expiresAt: tokens.expiry_date!,
    };

    return data.access_token!;
  } catch (error) {
    const code = (error as Error & { code?: string }).code;
    if (code === "invalid_grant" && !envRefreshToken) {
      await clearGmailTokens().catch(() => undefined);
    }
    throw error;
  }
}

export async function getAccessToken(forceRefresh = false): Promise<string> {
  if (
    !forceRefresh &&
    accessTokenCache &&
    accessTokenCache.expiresAt > Date.now() + 60_000
  ) {
    return accessTokenCache.token;
  }

  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = refreshAccessToken().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export function invalidateAccessToken() {
  accessTokenCache = null;
}
