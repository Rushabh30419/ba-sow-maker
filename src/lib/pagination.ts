// Lightweight cursor-based pagination. The cursor is just a Base64-encoded
// {createdAt,id} pair so duplicate timestamps are still ordered deterministically.

import { z } from "zod";

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

export const cursorPageSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
  q: z.string().max(200).optional(),
});

export interface CursorPage<T> {
  data: T[];
  nextCursor: string | null;
  total?: number;
}

export function encodeCursor(value: { createdAt: Date | string; id: string | number }): string {
  const ts = value.createdAt instanceof Date ? value.createdAt.toISOString() : value.createdAt;
  return Buffer.from(JSON.stringify({ createdAt: ts, id: String(value.id) })).toString("base64url");
}

export function decodeCursor(cursor: string): { createdAt: string; id: string } | null {
  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf8");
    const obj = JSON.parse(decoded);
    if (typeof obj?.createdAt === "string" && typeof obj?.id === "string") return obj;
  } catch {}
  return null;
}
