import crypto from "node:crypto";
import { eq, or } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { computeMatch, PUBLISHED_MATCH_SCORE } from "../ai/matcher";
import { db } from "../db";
import { items, matchColumns, matchDismissals, matches } from "../db/schema";
import { cleanupUploadedImage, processUploadedImage, processUploadedImages, readPrivateImage } from "./media";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface EditableItem {
  userId: string;
  status: string;
  createdAt: number;
}

export function reportEditDeadline(createdAt: number, windowHours: number): number {
  return createdAt + windowHours * 3_600_000;
}

export function isReportEditable(
  item: EditableItem,
  viewerId: string | null,
  hasClaim: boolean,
  windowHours: number,
  now = Date.now()
): boolean {
  return Boolean(
    viewerId &&
      viewerId === item.userId &&
      item.status === "OPEN" &&
      !hasClaim &&
      windowHours > 0 &&
      now < reportEditDeadline(item.createdAt, windowHours)
  );
}

export function assertReportEditable(
  item: EditableItem,
  viewerId: string | null,
  hasClaim: boolean,
  windowHours: number,
  now = Date.now()
): void {
  if (!viewerId) throw new HTTPException(401, { message: "Sign in to edit this report." });
  if (viewerId !== item.userId) throw new HTTPException(403, { message: "Only the reporter can edit this report." });
  if (item.status !== "OPEN") throw new HTTPException(409, { message: "This report can no longer be edited." });
  if (hasClaim) throw new HTTPException(409, { message: "Editing closed because a claim was submitted." });
  if (windowHours <= 0 || now >= reportEditDeadline(item.createdAt, windowHours)) {
    throw new HTTPException(410, { message: `The ${windowHours}-hour editing window has ended.` });
  }
}

export async function reconcileMatchesForItem(
  tx: Transaction,
  edited: typeof items.$inferSelect,
  embedding: number[] | null,
  now: number
): Promise<number> {
  const oppositeType = edited.type === "LOST" ? "FOUND" : "LOST";
  const candidates = await tx.select(matchColumns).from(items).where(eq(items.type, oppositeType));
  const existing = await tx.select().from(matches)
    .where(or(eq(matches.lostItemId, edited.id), eq(matches.foundItemId, edited.id)));
  const byPair = new Map(existing.map((match) => [`${match.lostItemId}:${match.foundItemId}`, match]));
  const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const affected = new Set<string>();

  let active = 0;
  for (const candidate of candidates) {
    if (["RETURNED", "WITHDRAWN"].includes(candidate.status)) continue;
    const lost = edited.type === "LOST" ? edited : candidate;
    const found = edited.type === "FOUND" ? edited : candidate;
    const result = computeMatch({ ...edited, embedding }, candidate);
    const key = `${lost.id}:${found.id}`;
    const previous = byPair.get(key);
    byPair.delete(key);

    if (result.score < PUBLISHED_MATCH_SCORE) {
      if (previous) {
        affected.add(lost.id === edited.id ? found.id : lost.id);
        await tx.delete(matchDismissals).where(eq(matchDismissals.matchId, previous.id));
        await tx.delete(matches).where(eq(matches.id, previous.id));
      }
      continue;
    }

    active++;
    if (previous) {
      await tx.update(matches)
        .set({ score: result.score, reasonsJson: JSON.stringify(result.reasons) })
        .where(eq(matches.id, previous.id));
    } else {
      affected.add(lost.id === edited.id ? found.id : lost.id);
      await tx.insert(matches).values({
        id: `M-${crypto.randomUUID()}`,
        lostItemId: lost.id,
        foundItemId: found.id,
        score: result.score,
        reasonsJson: JSON.stringify(result.reasons),
        dismissed: false,
        createdAt: now,
      });
    }
  }

  for (const stale of byPair.values()) {
    affected.add(stale.lostItemId === edited.id ? stale.foundItemId : stale.lostItemId);
    await tx.delete(matchDismissals).where(eq(matchDismissals.matchId, stale.id));
    await tx.delete(matches).where(eq(matches.id, stale.id));
  }

  for (const id of affected) {
    const candidate = candidateById.get(id);
    if (!candidate || candidate.step >= 3) continue;
    const remaining = await tx.select({ id: matches.id }).from(matches)
      .where(or(eq(matches.lostItemId, id), eq(matches.foundItemId, id)));
    await tx.update(items).set({ step: remaining.length > 0 ? 2 : 1 }).where(eq(items.id, id));
  }
  return active;
}

type MediaUrls = Pick<typeof items.$inferSelect, "publicImageUrl" | "privateImageUrl">;

export async function prepareEditMedia(
  existing: MediaUrls & { sensitive: boolean },
  uploaded: File | null,
  sensitive: boolean
): Promise<MediaUrls | null> {
  if (uploaded) return processUploadedImage(Buffer.from(await uploaded.arrayBuffer()), sensitive);
  if (!sensitive || (existing.sensitive && !existing.publicImageUrl)) return null;

  const { privateImageUrl } = existing;
  const hidden = { publicImageUrl: null, privateImageUrl };
  const original = await readPrivateImage(privateImageUrl);
  if (!original) return hidden;
  try {
    const regenerated = await processUploadedImage(original, true);
    const next = { publicImageUrl: regenerated.publicImageUrl, privateImageUrl };
    // A metadata edit needs only the new mask, not another lossy copy of the original.
    disposeOldMedia(regenerated, next);
    return next;
  } catch (error) {
    if (error instanceof HTTPException && error.status === 400) return hidden;
    throw error;
  }
}

export function disposeOldMedia(old: MediaUrls, next: MediaUrls): void {
  cleanupUploadedImage({
    publicImageUrl: old.publicImageUrl !== next.publicImageUrl ? old.publicImageUrl : null,
    privateImageUrl: old.privateImageUrl !== next.privateImageUrl ? old.privateImageUrl : null,
  });
}

export async function prepareEditGallery(existing: MediaUrls[], uploaded: File[], wasSensitive: boolean, sensitive: boolean): Promise<MediaUrls[] | null> {
  if (uploaded.length) return processUploadedImages(uploaded, sensitive);
  if (!sensitive) return null;
  const next: MediaUrls[] = [];
  try {
    for (const photo of existing) next.push(await prepareEditMedia({ ...photo, sensitive: wasSensitive }, null, sensitive) || photo);
    return next;
  } catch (error) {
    disposeOldGallery(next, existing);
    throw error;
  }
}

export function disposeOldGallery(old: MediaUrls[], next: MediaUrls[]): void {
  const retained = new Set(next.flatMap(photo => [photo.publicImageUrl, photo.privateImageUrl]));
  for (const photo of old) cleanupUploadedImage({
    publicImageUrl: retained.has(photo.publicImageUrl) ? null : photo.publicImageUrl,
    privateImageUrl: retained.has(photo.privateImageUrl) ? null : photo.privateImageUrl,
  });
}
