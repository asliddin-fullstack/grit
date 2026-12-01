// WebCrypto AES-GCM + PBKDF2 envelope for vault encryption.

function b64(buf: ArrayBuffer | Uint8Array): string {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s);
}
function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

async function deriveKey(password: string, salt: BufferSource, iterations: number) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey(
    "raw",
    enc.encode(password) as BufferSource,
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export interface EncryptedEnvelope {
  app: string;
  encrypted: true;
  version: number;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  cipher: { name: "AES-GCM"; iv: string };
  ciphertext: string;
  exportedAt: string;
}

const ITERS = 200_000;

export async function encryptJSON(
  plaintext: string,
  password: string,
  version: number,
  app: string,
): Promise<EncryptedEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERS);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  return {
    app,
    encrypted: true,
    version,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: ITERS, salt: b64(salt) },
    cipher: { name: "AES-GCM", iv: b64(iv) },
    ciphertext: b64(ct),
    exportedAt: new Date().toISOString(),
  };
}

export async function decryptJSON(env: EncryptedEnvelope, password: string): Promise<string> {
  const salt = unb64(env.kdf.salt);
  const iv = unb64(env.cipher.iv);
  const key = await deriveKey(password, salt as BufferSource, env.kdf.iterations);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    unb64(env.ciphertext) as BufferSource,
  );
  return new TextDecoder().decode(pt);
}

export function isEncryptedEnvelope(x: unknown): x is EncryptedEnvelope {
  return (
    !!x &&
    typeof x === "object" &&
    (x as Record<string, unknown>).encrypted === true &&
    typeof (x as Record<string, unknown>).ciphertext === "string"
  );
}
