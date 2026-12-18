import { hash, verify, Algorithm } from '@node-rs/argon2';
import crypto from 'node:crypto';

const ARGON2_OPTIONS = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  outputLen: 32,
  parallelism: 1
};

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(byteLength: number = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Generates a human-friendly yet high-entropy invitation code (16 alphanumeric chars grouped XXXX-XXXX-XXXX-XXXX).
 * The raw code is shown only once at creation; only its SHA-256 hash is persisted.
 */
export function generateInviteCode(): { rawCode: string; normalized: string; hash: string; hint: string } {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(16);
  let chars = '';
  for (let i = 0; i < 16; i++) {
    chars += alphabet[bytes[i]! % alphabet.length];
  }
  const rawCode = `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
  const normalized = normalizeInviteCode(rawCode);
  return {
    rawCode,
    normalized,
    hash: sha256Hex(normalized),
    hint: `${chars.slice(0, 4)}••••${chars.slice(12, 16)}`
  };
}

export function normalizeInviteCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}
