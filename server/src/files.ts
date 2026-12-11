import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const uploadsRoot = path.join(here, '..', 'uploads');

function httpError(status: number, code: string, message: string): Error {
  return Object.assign(new Error(message), { status, code });
}

function extensionFor(mime: string): string {
  if (mime.includes('png')) return 'png';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('svg')) return 'svg';
  return 'bin';
}

export function writeUpload(folder: string, filename: string, body: Buffer | string): string {
  const directory = path.join(uploadsRoot, folder);
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, filename), body);
  return `/uploads/${folder}/${filename}`;
}

export function writeSeedImage(relativePath: string, svg: string): string {
  const filePath = path.join(uploadsRoot, relativePath);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, svg, 'utf8');
  return `/uploads/${relativePath.replaceAll('\\', '/')}`;
}

function parseDataImage(trimmed: string): { mime: string; body: Buffer } {
  const encoded = trimmed.match(/^data:([^;,]+);base64,([\s\S]+)$/);
  if (!encoded?.[1] || !encoded?.[2]) {
    throw httpError(400, 'VALIDATION_ERROR', 'Image must be a file');
  }
  const body = Buffer.from(encoded[2], 'base64');
  if (body.length > 8 * 1024 * 1024) {
    throw httpError(400, 'VALIDATION_ERROR', 'Image is too large');
  }
  return { mime: encoded[1], body };
}

/** Wallet receipts: always persist `data:` in DB — Render disk is ephemeral. */
export function storeWalletReceipt(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw httpError(400, 'VALIDATION_ERROR', 'Image is required');
  if (trimmed.startsWith('/uploads/')) return trimmed;
  if (trimmed.startsWith('data:')) {
    parseDataImage(trimmed);
    return trimmed;
  }
  return storeImage(trimmed, 'wallet-receipts');
}

export function uploadRelativePath(stored: string): string | null {
  const value = stored.trim();
  if (!value) return null;
  if (value.startsWith('/uploads/') || value.startsWith('uploads/')) {
    return value.replace(/^\/?uploads\//, '').replace(/\.\./g, '');
  }
  try {
    const url = new URL(value);
    const match = url.pathname.match(/^\/uploads\/(.+)$/i);
    if (match?.[1]) return match[1].replace(/\.\./g, '');
  } catch {
    /* not a URL */
  }
  return null;
}

export function isDataImageReadable(stored: string): boolean {
  const match = stored.trim().match(/^data:([^;,]+);base64,([\s\S]+)$/i);
  if (!match?.[2]) return false;
  try {
    return Buffer.from(match[2].replace(/\s/g, ''), 'base64').length > 0;
  } catch {
    return false;
  }
}

/** Render keeps clinic images as data URLs in Postgres; cap them so catalog JSON stays phone-safe. */
export const MAX_CLINIC_DATA_IMAGE_CHARS = 400_000;
/** List/search payloads only keep tiny inline thumbs (or http/uploads paths). */
export const MAX_LIST_DATA_IMAGE_CHARS = 100_000;

export function isDataImageUrl(value: string | null | undefined): boolean {
  return Boolean(value?.trim().startsWith('data:'));
}

export function isOversizedDataImage(
  value: string | null | undefined,
  maxChars = MAX_CLINIC_DATA_IMAGE_CHARS,
): boolean {
  const trimmed = value?.trim();
  if (!trimmed || !trimmed.startsWith('data:')) return false;
  return trimmed.length > maxChars;
}

export function storeImage(value: string, folder: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw httpError(400, 'VALIDATION_ERROR', 'Image is required');
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  const svg = trimmed.match(/^data:image\/svg\+xml;(?:charset=utf-8)?,([\s\S]+)$/);
  if (svg?.[1]) {
    return writeUpload(folder, `${randomUUID()}.svg`, decodeURIComponent(svg[1]));
  }

  const encoded = trimmed.match(/^data:([^;,]+);base64,([\s\S]+)$/);
  if (!encoded?.[1] || !encoded[2]) {
    throw httpError(400, 'VALIDATION_ERROR', 'Image must be a file');
  }

  const body = Buffer.from(encoded[2], 'base64');
  if (body.length > 8 * 1024 * 1024) {
    throw httpError(400, 'VALIDATION_ERROR', 'Image is too large');
  }
  if (process.env.DATABASE_URL?.trim()) {
    // Clinic/doctor galleries ride inside list JSON; refuse multi-MB data URLs that OOM phones.
    if (folder.startsWith('clinics/') && trimmed.length > MAX_CLINIC_DATA_IMAGE_CHARS) {
      throw httpError(400, 'VALIDATION_ERROR', 'Image is too large; compress it before upload');
    }
    return trimmed;
  }
  return writeUpload(folder, `${randomUUID()}.${extensionFor(encoded[1])}`, body);
}

export function absoluteUrl(base: string, url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  return `${base}${url}`;
}

/** Disk uploads on Render are ephemeral; data URLs in Postgres survive deploys. */
export function isStoredImageAvailable(stored: string | null | undefined): boolean {
  const value = stored?.trim();
  if (!value) return false;
  if (/^data:[^;,]+;base64,.+/i.test(value)) return true;
  if (value.startsWith('http://') || value.startsWith('https://')) return true;
  if (value.startsWith('/uploads/') || value.startsWith('uploads/')) {
    const relative = value.replace(/^\/?uploads\//, '').replace(/\.\./g, '');
    return existsSync(path.join(uploadsRoot, relative));
  }
  return true;
}

export function publicStoredImageUrl(
  base: string,
  stored: string | null | undefined,
): string | undefined {
  if (!isStoredImageAvailable(stored)) return undefined;
  return absoluteUrl(base, stored!.trim());
}
