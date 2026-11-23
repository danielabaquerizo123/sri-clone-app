import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";
import { chmod, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export type GmailTokens = {
  access_token?: string;
  refresh_token?: string;
  expiry_date?: number;
  scope?: string;
  token_type?: string;
};

type EncryptedEnvelope = {
  v: number;
  iv: string;
  tag: string;
  data: string;
};

const STORE_VERSION = 1;
const KEY_SALT = "tributacion-en-linea:gmail-token-store:v1";
const DEFAULT_STORE_PATH = path.resolve(process.cwd(), ".data", "gmail-tokens.json");

function getStorePath() {
  return process.env.GMAIL_TOKEN_STORE_PATH?.trim() || DEFAULT_STORE_PATH;
}

function getEncryptionKey() {
  const secret = process.env.GMAIL_TOKEN_ENCRYPTION_KEY?.trim();
  if (!secret || secret.length < 32) return null;
  return scryptSync(secret, KEY_SALT, 32);
}

function encrypt(tokens: GmailTokens): EncryptedEnvelope {
  const key = getEncryptionKey();
  if (!key) {
    throw new Error("GMAIL_TOKEN_ENCRYPTION_KEY no está configurada (mínimo 32 caracteres).");
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(tokens), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);

  return {
    v: STORE_VERSION,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: encrypted.toString("base64"),
  };
}

function decrypt(envelope: EncryptedEnvelope): GmailTokens {
  const key = getEncryptionKey();
  if (!key) {
    throw new Error("GMAIL_TOKEN_ENCRYPTION_KEY no está configurada (mínimo 32 caracteres).");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(envelope.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.data, "base64")),
    decipher.final(),
  ]);

  return JSON.parse(plaintext.toString("utf8")) as GmailTokens;
}

export async function loadGmailTokens(): Promise<GmailTokens | null> {
  try {
    const raw = await readFile(getStorePath(), "utf8");
    const envelope = JSON.parse(raw) as EncryptedEnvelope;

    if (
      envelope?.v !== STORE_VERSION ||
      typeof envelope.iv !== "string" ||
      typeof envelope.tag !== "string" ||
      typeof envelope.data !== "string"
    ) {
      return null;
    }

    return decrypt(envelope);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error("No fue posible leer el almacén de tokens de Gmail.");
  }
}

export async function saveGmailTokens(tokens: GmailTokens): Promise<void> {
  const target = getStorePath();
  await mkdir(path.dirname(target), { recursive: true });

  const temporary = `${target}.${process.pid}.tmp`;
  const envelope = encrypt(tokens);

  await writeFile(temporary, JSON.stringify(envelope), {
    encoding: "utf8",
    mode: 0o600,
  });
  await chmod(temporary, 0o600).catch(() => undefined);
  await rename(temporary, target);
}

export async function clearGmailTokens(): Promise<void> {
  try {
    await unlink(getStorePath());
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new Error("No fue posible borrar el almacén de tokens de Gmail.");
    }
  }
}

export function hasEnvRefreshToken() {
  return Boolean(process.env.GOOGLE_REFRESH_TOKEN?.trim());
}

export function isTokenStoreConfigured() {
  return Boolean(getEncryptionKey());
}
