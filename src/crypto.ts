// Enkripsi soal dengan sandi (AES-GCM, kunci dari PBKDF2-SHA256).
// Dipakai di Node (scripts/convert.ts) dan di browser (src/main.ts).
import type { Encrypted } from "./types.ts";

const ITER = 250_000;
const enc = new TextEncoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: ITER, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptJSON(value: unknown, password: string): Promise<Encrypted> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const data = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(value))),
  );
  return { salt: b64(salt), iv: b64(iv), data: b64(data) };
}

/** Melempar error jika sandi salah. */
export async function decryptJSON<T>(e: Encrypted, password: string): Promise<T> {
  const key = await deriveKey(password, unb64(e.salt));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv) }, key, unb64(e.data) as BufferSource);
  return JSON.parse(new TextDecoder().decode(plain));
}
