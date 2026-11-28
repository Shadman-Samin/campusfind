import crypto from "node:crypto";
import { config } from "../config";

const key = Buffer.from(config.handoverKey, "hex");
const digits = /^\d{6}$/;

export function sealPickupCode(claimId: string, code: string): string {
  if (!digits.test(code)) throw new Error("Invalid pickup code.");
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(claimId));
  const ciphertext = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
  // v1: 12-byte nonce, 6-byte ciphertext, 16-byte authentication tag.
  return `v1:${Buffer.concat([nonce, ciphertext, cipher.getAuthTag()]).toString("hex")}`;
}

export function openPickupCode(claimId: string, stored: string): string {
  if (!/^v1:[0-9a-f]{68}$/.test(stored)) throw new Error("Invalid pickup record.");
  const bytes = Buffer.from(stored.slice(3), "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(claimId));
  decipher.setAuthTag(bytes.subarray(18));
  const code = Buffer.concat([decipher.update(bytes.subarray(12, 18)), decipher.final()]).toString("utf8");
  if (!digits.test(code)) throw new Error("Invalid pickup record.");
  return code;
}

function sameCode(left: string, right: string): boolean {
  return crypto.timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

export function issuePickupCode(claimId: string, previous: string | null = null): string {
  const prior = previous === null ? null : openPickupCode(claimId, previous);
  let code: string;
  do { code = String(crypto.randomInt(100000, 1000000)); } while (prior !== null && sameCode(code, prior));
  return sealPickupCode(claimId, code);
}

export function matchesPickupCode(claimId: string, stored: string | null, candidate: string): boolean {
  return stored !== null && digits.test(candidate) && sameCode(openPickupCode(claimId, stored), candidate);
}
