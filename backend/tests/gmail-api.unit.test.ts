import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import {
  buildRecoveryEmail,
} from "../src/services/email/recovery-email.template";
import {
  enviarCodigoRecuperacion,
  getEmailProvider,
} from "../src/services/email/email.service";
import {
  buildAuthorizationUrl,
  createOAuthState,
  invalidateAccessToken,
  verifyOAuthState,
} from "../src/services/email/gmail-oauth.service";
import {
  clearGmailTokens,
  loadGmailTokens,
  saveGmailTokens,
} from "../src/services/email/gmail-token-store";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SEND_URL =
  "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function main() {
  const originalFetch = global.fetch;
  const originalEnv = { ...process.env };
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "gmail-api-test-"));
  const tokenPath = path.join(tempDir, "gmail-tokens.json");

  try {
    process.env.GMAIL_OAUTH_STATE_SECRET =
      "test-state-secret-with-enough-entropy-for-hmac";
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
    process.env.GOOGLE_REDIRECT_URI =
      "http://localhost:3001/api/auth/google/callback";
    process.env.GMAIL_SENDER_EMAIL = "sender@example.invalid";
    process.env.GMAIL_TOKEN_ENCRYPTION_KEY =
      "test-encryption-key-with-at-least-32-characters";
    process.env.GMAIL_TOKEN_STORE_PATH = tokenPath;
    delete process.env.GOOGLE_REFRESH_TOKEN;
    delete process.env.EMAIL_PROVIDER;

    assert.equal(getEmailProvider(), "smtp");
    process.env.EMAIL_PROVIDER = "gmail_api";
    assert.equal(getEmailProvider(), "gmail_api");
    process.env.EMAIL_PROVIDER = "invalid";
    assert.throws(() => getEmailProvider(), /EMAIL_PROVIDER/);
    process.env.EMAIL_PROVIDER = "smtp";
    console.log("PASS: selección de proveedor smtp/gmail_api y valor inválido");

    const content = buildRecoveryEmail("123456");
    assert.match(content.subject, /Código de recuperación/);
    assert.match(content.text, /123456/);
    assert.match(content.html, /123456/);
    console.log("PASS: plantilla compartida de recuperación");

    const state = createOAuthState();
    assert.equal(verifyOAuthState(state, state), true);
    assert.equal(verifyOAuthState(state, "otro-state"), false);
    assert.equal(verifyOAuthState(state.replace(/.$/, "x"), state), false);

    const expiredPayload = `nonce.${(Date.now() - 11 * 60 * 1000).toString(36)}`;
    const expiredSignature = createHmac(
      "sha256",
      process.env.GMAIL_OAUTH_STATE_SECRET
    )
      .update(expiredPayload)
      .digest("base64url");
    const expiredState = `${expiredPayload}.${expiredSignature}`;
    assert.equal(verifyOAuthState(expiredState, expiredState), false);

    const authUrl = new URL(buildAuthorizationUrl(state));
    assert.equal(authUrl.searchParams.get("scope"), "https://www.googleapis.com/auth/gmail.send");
    assert.equal(authUrl.searchParams.get("access_type"), "offline");
    assert.equal(authUrl.searchParams.get("prompt"), "consent");
    assert.equal(authUrl.searchParams.get("state"), state);
    assert.equal(
      authUrl.searchParams.get("redirect_uri"),
      "http://localhost:3001/api/auth/google/callback"
    );
    console.log("PASS: state OAuth firmado, caducidad y URL de autorización");

    await saveGmailTokens({
      refresh_token: "refresh-secret-value",
      access_token: "access-secret-value",
      expiry_date: Date.now() + 3600_000,
    });
    const storedRaw = await readFile(tokenPath, "utf8");
    assert.equal(storedRaw.includes("refresh-secret-value"), false);
    assert.equal(storedRaw.includes("access-secret-value"), false);
    const loaded = await loadGmailTokens();
    assert.equal(loaded?.refresh_token, "refresh-secret-value");
    assert.equal(loaded?.access_token, "access-secret-value");
    await clearGmailTokens();
    assert.equal(await loadGmailTokens(), null);
    console.log("PASS: almacén cifrado AES-256-GCM y borrado de tokens");

    process.env.EMAIL_PROVIDER = "gmail_api";
    process.env.GOOGLE_REFRESH_TOKEN = "env-refresh-secret";
    invalidateAccessToken();

    const calls: Array<{ url: string; init?: RequestInit }> = [];
    global.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });

      if (url === TOKEN_URL) {
        return jsonResponse({
          access_token: "access-token-1",
          expires_in: 3600,
          token_type: "Bearer",
        });
      }

      if (url === SEND_URL) {
        return jsonResponse({ id: "message-id" });
      }

      throw new Error(`URL inesperada en prueba: ${url}`);
    }) as typeof fetch;

    await enviarCodigoRecuperacion({
      to: "destino@example.invalid",
      code: "654321",
    });

    assert.equal(calls.length, 2);
    const tokenCall = calls[0];
    const sendCall = calls[1];
    assert.equal(tokenCall.url, TOKEN_URL);
    assert.match(String(tokenCall.init?.body), /grant_type=refresh_token/);
    assert.match(String(tokenCall.init?.body), /refresh_token=env-refresh-secret/);
    assert.equal(sendCall.url, SEND_URL);
    assert.equal(
      (sendCall.init?.headers as Record<string, string>).Authorization,
      "Bearer access-token-1"
    );

    const raw = JSON.parse(String(sendCall.init?.body)).raw as string;
    const decoded = Buffer.from(raw, "base64url").toString("utf8");
    assert.match(decoded, /654321/);
    assert.match(decoded, /destino@example\.invalid/);
    console.log("PASS: envío Gmail API por HTTPS con token refrescado y MIME correcto");

    invalidateAccessToken();
    let sendAttempts = 0;
    calls.length = 0;
    global.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      calls.push({ url });

      if (url === TOKEN_URL) {
        return jsonResponse({
          access_token: `access-token-${calls.length}`,
          expires_in: 3600,
        });
      }

      if (url === SEND_URL) {
        sendAttempts += 1;
        if (sendAttempts === 1) {
          return jsonResponse({ error: { status: "UNAUTHENTICATED" } }, 401);
        }
        return jsonResponse({ id: "message-id-retry" });
      }

      throw new Error(`URL inesperada en prueba: ${url}`);
    }) as typeof fetch;

    await enviarCodigoRecuperacion({
      to: "destino@example.invalid",
      code: "111111",
    });
    assert.equal(sendAttempts, 2);
    assert.equal(calls.filter((call) => call.url === TOKEN_URL).length, 2);
    console.log("PASS: reintento único tras 401 con renovación de access token");

    invalidateAccessToken();
    calls.length = 0;
    let tokenRefreshes = 0;
    global.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      calls.push({ url });

      if (url === TOKEN_URL) {
        tokenRefreshes += 1;
        return jsonResponse({
          access_token: `expiring-token-${tokenRefreshes}`,
          expires_in: 0,
        });
      }

      if (url === SEND_URL) {
        return jsonResponse({ id: "message-id-expiring" });
      }

      throw new Error(`URL inesperada en prueba: ${url}`);
    }) as typeof fetch;

    await enviarCodigoRecuperacion({
      to: "destino@example.invalid",
      code: "333333",
    });
    await enviarCodigoRecuperacion({
      to: "destino@example.invalid",
      code: "444444",
    });
    assert.equal(tokenRefreshes, 2);
    console.log("PASS: access token vencido se renueva antes del siguiente envío");

    invalidateAccessToken();
    global.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url === TOKEN_URL) {
        return jsonResponse({ error: "invalid_grant" }, 400);
      }
      throw new Error(`URL inesperada en prueba: ${url}`);
    }) as typeof fetch;

    await assert.rejects(
      () =>
        enviarCodigoRecuperacion({
          to: "destino@example.invalid",
          code: "222222",
        }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /invalid_grant/);
        assert.equal(error.message.includes("env-refresh-secret"), false);
        return true;
      }
    );
    console.log("PASS: token revocado/inválido falla sin exponer secretos");

    invalidateAccessToken();
    for (const invalidBody of [{}, { id: "" }, { error: { status: "DENIED" } }]) {
      global.fetch = (async (input: string | URL | Request) =>
        String(input) === TOKEN_URL
          ? jsonResponse({ access_token: "unit-test", expires_in: 3600 })
          : jsonResponse(invalidBody)) as typeof fetch;
      await assert.rejects(
        enviarCodigoRecuperacion({ to: "destino@example.invalid", code: "123456" }),
        /no confirmó el envío/
      );
    }
    console.log("PASS: HTTP 200 sin identificador no confirma envío");
    console.log("GMAIL_API_UNIT_TESTS_OK");
  } finally {
    global.fetch = originalFetch;
    process.env = originalEnv;
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

main().catch((error) => {
  console.error("TEST_FAILED", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
