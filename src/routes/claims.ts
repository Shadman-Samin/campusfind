import crypto from "node:crypto";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db";
import { claims, items, matches, notifications, users } from "../db/schema";
import { getSessionUser } from "../services/auth";
import { sendAlertEmail } from "../services/email";
import { issuePickupCode, matchesPickupCode, openPickupCode } from "../services/pickup-code";
import { config } from "../config";

import { reporterIdentity } from "../services/report-identity";

export const claimRoutes = new Hono();

const createClaimSchema = z.object({
  itemId: z.string().trim().min(1),
  lostItemId: z.string().trim().min(1),
  proofText: z.string().trim().min(3).max(1000),
});

const reviewClaimSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewerNote: z.string().max(500).optional().default(""),
  lostItemId: z.string().trim().min(1).optional(),
  reissue: z.boolean().optional().default(false),
});

const handoverSchema = z.object({
  handoverCode: z.string().transform((s) => s.replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x09e6))).pipe(z.string().regex(/^\d{6}$/)),
});

const CODE_TTL = 24 * 3600 * 1000;
const MAX_CODE_ATTEMPTS = 5;

async function updateReportState(tx: Pick<typeof db, "select" | "update">, itemIds: Array<string | null>) {
  const ids = [...new Set(itemIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return;
  const reports = await tx.select({ id: items.id, status: items.status }).from(items);
  const reportMap = new Map(reports.map((item) => [item.id, item]));
  const activeClaims = await tx.select().from(claims).where(and(
    inArray(claims.status, ["PENDING", "APPROVED"]),
    or(inArray(claims.itemId, ids), inArray(claims.lostItemId, ids))
  ));
  const linkedMatches = await tx.select().from(matches).where(or(inArray(matches.lostItemId, ids), inArray(matches.foundItemId, ids)));
  for (const id of ids) {
    if (!reportMap.has(id) || ["RETURNED", "WITHDRAWN"].includes(reportMap.get(id)!.status)) continue;
    const claimed = activeClaims.some((claim) => claim.itemId === id || claim.lostItemId === id);
    const matched = linkedMatches.some((match) =>
      (match.lostItemId === id || match.foundItemId === id) &&
      reportMap.get(match.lostItemId)?.status !== "RETURNED" && reportMap.get(match.foundItemId)?.status !== "RETURNED"
    );
    await tx.update(items).set({ status: claimed ? "CLAIMED" : "OPEN", step: claimed ? 3 : matched ? 2 : 1 }).where(eq(items.id, id));
  }
}

// POST /api/claims (Claimant submits private ownership proof -> Step 3)
claimRoutes.post("/", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Please sign in to submit an ownership claim." }, 401);

  const body = await c.req.json().catch(() => null);
  const parsed = createClaimSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Select your LOST report and provide a clear ownership proof." }, 400);

  const result = await db.transaction(async (tx) => {
    const [item] = await tx.select().from(items).where(eq(items.id, parsed.data.itemId));
    if (!item) throw new HTTPException(404, { message: "Item not found." });
    if (item.type !== "FOUND") throw new HTTPException(400, { message: "Ownership claims must target a FOUND report." });
    if (item.userId === user.id) throw new HTTPException(400, { message: "You cannot submit a claim on your own report." });
    if (["RETURNED", "WITHDRAWN"].includes(item.status)) throw new HTTPException(409, { message: "This item has already been returned." });
    const [lost] = await tx.select().from(items).where(eq(items.id, parsed.data.lostItemId));
    if (!lost || lost.type !== "LOST") throw new HTTPException(400, { message: "Select a valid LOST report." });
    if (lost.userId !== user.id) throw new HTTPException(403, { message: "The LOST report must belong to you." });
    if (["RETURNED", "WITHDRAWN"].includes(lost.status)) throw new HTTPException(409, { message: "Your LOST report is already resolved." });
    const winners = await tx.select().from(claims).where(and(
      inArray(claims.status, ["APPROVED", "COMPLETED"]), or(eq(claims.itemId, item.id), eq(claims.lostItemId, lost.id))
    ));
    if (winners.length) throw new HTTPException(409, { message: "One of these reports already has an approved ownership claim." });
    const duplicate = await tx.select().from(claims).where(and(eq(claims.itemId, item.id), eq(claims.claimantId, user.id), inArray(claims.status, ["PENDING", "APPROVED"])));
    if (duplicate.length) throw new HTTPException(409, { message: "You already have an active claim for this item." });
    const now = Date.now();
    const claimId = `CLM-${crypto.randomUUID()}`;
    await tx.insert(claims).values({ id: claimId, itemId: item.id, lostItemId: lost.id, claimantId: user.id,
      proofText: parsed.data.proofText, status: "PENDING", createdAt: now, updatedAt: now });
    await tx.update(items).set({ step: 3, status: "CLAIMED" }).where(inArray(items.id, [item.id, lost.id]));
    const [poster] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, item.userId));
    if (poster) await tx.insert(notifications).values({
      id: `notif-${crypto.randomUUID()}`, userId: poster.id, title: "New Ownership Verification Claim",
      message: "Ownership proof was submitted for your report. Review it in My Activity.",
      itemId: item.id, read: false, createdAt: now,
    });
    return { claimId, poster };
  });
  if (result.poster) {
    await sendAlertEmail(
      result.poster.email,
      "[CampusFind] Ownership claim submitted",
      `Ownership proof was submitted for your report. Sign in to review it in My Activity: ${config.appUrl}/#activity`
    );
  }

  return c.json({ ok: true, claimId: result.claimId }, 201);
});

// GET /api/claims/my-activity (My Reports, My Outgoing Claims, Incoming Claims to Review)
claimRoutes.get("/my-activity", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

   const allItems = await db.select({ id: items.id, userId: items.userId, anonymous: items.anonymous, title: items.title, type: items.type,
     status: items.status, step: items.step, zone: items.zone, category: items.category,
    custody: items.custody, privateVerificationDetail: items.privateVerificationDetail, createdAt: items.createdAt }).from(items).orderBy(desc(items.createdAt));
  const allClaims = await db.select().from(claims).orderBy(desc(claims.createdAt));
  const allUsers = await db.select({ id: users.id, name: users.name, email: users.email, studentId: users.studentId }).from(users);

  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  const myReports = allItems
    .filter((i) => i.userId === user.id || user.role === "staff")
    .map((i) => ({
      ...reporterIdentity({ ...i, reporterName: userMap.get(i.userId)?.name, reporterEmail: userMap.get(i.userId)?.email, reporterStudentId: userMap.get(i.userId)?.studentId }, user.id, user.role),
      id: i.id,
      title: i.title,
      type: i.type,
      category: i.category,
      zone: i.zone,
       location: i.zone || "Location not specified",
      custody: i.custody,
      step: i.step,
      status: i.status,
      privateVerificationDetail: i.privateVerificationDetail,
      createdAt: i.createdAt,
    }));

  const outgoingClaims = allClaims
    .filter((cl) => cl.claimantId === user.id)
    .map((cl) => {
      const item = itemMap.get(cl.itemId);
      const poster = item ? userMap.get(item.userId) : null;
      const expired = !cl.handoverCodeExpiresAt || cl.handoverCodeExpiresAt <= Date.now();
      const locked = cl.handoverAttempts >= MAX_CODE_ATTEMPTS;
      return {
        id: cl.id,
        itemId: cl.itemId,
        lostItemId: cl.lostItemId,
        lostItemTitle: cl.lostItemId ? itemMap.get(cl.lostItemId)?.title : null,
        ...(item ? reporterIdentity({ ...item, reporterName: poster?.name, reporterEmail: poster?.email, reporterStudentId: poster?.studentId }, user.id, user.role) : {}),
        itemTitle: item?.title || "Unknown Item",
        itemZone: item?.zone || "",
        custody: item?.custody || "FINDER",
        proofText: cl.proofText,
        status: cl.status,
        // Claimant sees handover code & finder contact ONLY after approval
        handoverCode: cl.status === "APPROVED" && !expired && !locked && cl.handoverCode !== null ? openPickupCode(cl.id, cl.handoverCode) : null,
        handoverCodeExpiresAt: cl.handoverCodeExpiresAt,
        handoverAttempts: cl.handoverAttempts,
        handoverExpired: cl.status === "APPROVED" && expired,
        handoverLocked: cl.status === "APPROVED" && locked,
        contactEmail: cl.status === "APPROVED" && (!item?.anonymous || user.role === "staff") ? poster?.email : null,
        reviewerNote: cl.reviewerNote,
        createdAt: cl.createdAt,
      };
    });

  const incomingClaims = allClaims
    .filter((cl) => {
      const item = itemMap.get(cl.itemId);
      if (!item) return false;
      return item.userId === user.id || user.role === "staff";
    })
    .map((cl) => {
      const item = itemMap.get(cl.itemId)!;
      const claimant = userMap.get(cl.claimantId);
      const anonymousClaimant = Boolean(cl.lostItemId && itemMap.get(cl.lostItemId)?.anonymous && user.role !== "staff");
      return {
        id: cl.id,
        itemId: cl.itemId,
        itemStatus: item.status,
        lostItemId: cl.lostItemId,
        lostItemTitle: cl.lostItemId ? itemMap.get(cl.lostItemId)?.title : null,
        claimantAnonymous: anonymousClaimant,
        claimantId: anonymousClaimant ? undefined : cl.claimantId,
        eligibleLostReports: cl.lostItemId ? [] : allItems.filter((report) => report.type === "LOST" && report.userId === cl.claimantId && !["RETURNED", "WITHDRAWN"].includes(report.status)).map((report) => ({ id: report.id, title: report.title })),
        itemTitle: item.title,
        itemType: item.type,
        privateVerificationDetail: item.privateVerificationDetail || "(None provided)",
        claimantName: anonymousClaimant ? "Anonymous" : claimant?.name || "Student",
        claimantEmail: anonymousClaimant ? "" : claimant?.email || "",
        claimantStudentId: anonymousClaimant ? "" : claimant?.studentId || "",
        proofText: cl.proofText,
        status: cl.status,
        handoverCodeExpiresAt: cl.handoverCodeExpiresAt,
        handoverAttempts: cl.handoverAttempts,
        handoverExpired: cl.status === "APPROVED" && (!cl.handoverCodeExpiresAt || cl.handoverCodeExpiresAt <= Date.now()),
        handoverLocked: cl.status === "APPROVED" && cl.handoverAttempts >= MAX_CODE_ATTEMPTS,
        reviewerNote: cl.reviewerNote,
        createdAt: cl.createdAt,
      };
    });

  return c.json({ myReports, outgoingClaims, incomingClaims });
});

// PATCH /api/claims/:id/review (Finder / Desk Approves or Rejects claim)
claimRoutes.patch("/:id/review", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = reviewClaimSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Invalid review decision." }, 400);

  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq(claims.id, id));
    if (!claim) throw new HTTPException(404, { message: "Claim not found." });
    const [item] = await tx.select().from(items).where(eq(items.id, claim.itemId));
    if (!item) throw new HTTPException(404, { message: "Item not found." });
    if (item.userId !== user.id && user.role !== "staff") throw new HTTPException(403, { message: "Only the reporter or campus desk can review this claim." });
    if (claim.status === "COMPLETED" || item.status === "RETURNED") throw new HTTPException(409, { message: "This handover is already completed." });
    if (claim.status === "REJECTED") {
      if (parsed.data.decision === "REJECTED") return { status: claim.status };
      throw new HTTPException(409, { message: "A rejected claim cannot be approved. Submit a new claim." });
    }
    if (claim.status === "APPROVED" && parsed.data.decision === "REJECTED") throw new HTTPException(409, { message: "An approved claim cannot be reversed through claim review." });
    const now = Date.now();
    let lostItemId = claim.lostItemId;
    let storedCode: string | null = null;
    if (parsed.data.decision === "APPROVED") {
      lostItemId ||= parsed.data.lostItemId || null;
      if (!lostItemId) throw new HTTPException(400, { message: "Select the corresponding claimant-owned LOST report before approval." });
      if (claim.lostItemId && parsed.data.lostItemId && claim.lostItemId !== parsed.data.lostItemId) throw new HTTPException(400, { message: "An existing report association cannot be changed." });
      const [lost] = await tx.select().from(items).where(eq(items.id, lostItemId));
      if (!lost || lost.type !== "LOST" || lost.userId !== claim.claimantId || item.type !== "FOUND") throw new HTTPException(400, { message: "The LOST and FOUND association is invalid." });
      if (["RETURNED", "WITHDRAWN"].includes(lost.status)) throw new HTTPException(409, { message: "The LOST report has already been resolved." });
      const winners = await tx.select().from(claims).where(and(inArray(claims.status, ["APPROVED", "COMPLETED"]), or(eq(claims.itemId, item.id), eq(claims.lostItemId, lostItemId))));
      if (winners.some((winner) => winner.id !== id)) throw new HTTPException(409, { message: "Another claim is already approved for one of these reports." });
      if (claim.status === "APPROVED" && !parsed.data.reissue) {
        if (!claim.lostItemId) {
          await tx.update(claims).set({ lostItemId }).where(eq(claims.id, id));
          await updateReportState(tx, [item.id, lostItemId]);
        }
        return { status: claim.status };
      }
      if (claim.status === "APPROVED" && claim.handoverCodeExpiresAt && claim.handoverCodeExpiresAt > now && claim.handoverAttempts < MAX_CODE_ATTEMPTS) throw new HTTPException(409, { message: "The pickup code is still active. Renew only an expired or locked code." });
      storedCode = issuePickupCode(id, claim.handoverCode);
    }
    await tx.update(claims).set({ status: parsed.data.decision, lostItemId, handoverCode: storedCode,
      handoverCodeExpiresAt: storedCode ? now + CODE_TTL : null, handoverAttempts: 0,
      reviewerNote: parsed.data.reviewerNote, updatedAt: now }).where(eq(claims.id, id));
    await updateReportState(tx, [item.id, lostItemId]);
    const [claimant] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, claim.claimantId));
    if (claimant) await tx.insert(notifications).values({
      id: `notif-${crypto.randomUUID()}`, userId: claimant.id,
      title: storedCode ? parsed.data.reissue ? "Pickup Code Renewed" : "Ownership Approved - Handover Code Ready" : "Verification Claim Rejected",
      message: storedCode ? "Your claim was approved. View your pickup code in My Activity." : "Your claim was not approved. View the review in My Activity.",
      itemId: item.id, read: false, createdAt: now,
    });
    return { status: parsed.data.decision, claimant };
  });
  if ("claimant" in result && result.claimant) await sendAlertEmail(result.claimant.email,
    "[CampusFind] Ownership claim update",
    result.status === "APPROVED"
      ? `Your claim was approved. Sign in to view your pickup code in My Activity: ${config.appUrl}/#activity`
      : `Your ownership claim was rejected. View My Activity for details: ${config.appUrl}/#activity`
  );
  return c.json({ ok: true, status: result.status });
});

// POST /api/claims/:id/complete-handover (Finder / Desk verifies 6-digit code -> Step 4 Returned)
claimRoutes.post("/:id/complete-handover", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = handoverSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Enter the 6-digit handover code." }, 400);

  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq(claims.id, id));
    if (!claim) throw new HTTPException(404, { message: "Claim not found." });
    const [item] = await tx.select().from(items).where(eq(items.id, claim.itemId));
    if (!item) throw new HTTPException(404, { message: "Item not found." });
    if (item.userId !== user.id && user.role !== "staff") throw new HTTPException(403, { message: "Only the finder or campus desk can complete handover." });
    if (claim.status === "COMPLETED") return { ok: true as const };
    if (claim.status !== "APPROVED") throw new HTTPException(409, { message: "This claim is not approved for pickup." });
    const now = Date.now();
    if (!claim.handoverCodeExpiresAt || claim.handoverCodeExpiresAt <= now) return { ok: false as const, status: 400 as const, error: "The handover code has expired. Renew it before pickup." };
    if (claim.handoverAttempts >= MAX_CODE_ATTEMPTS) return { ok: false as const, status: 429 as const, error: "The handover code is locked after five incorrect attempts. Renew it before pickup." };
    if (!matchesPickupCode(id, claim.handoverCode, parsed.data.handoverCode)) {
      // Return normally so the failed attempt commits rather than rolling back.
      await tx.update(claims).set({ handoverAttempts: claim.handoverAttempts + 1, updatedAt: now }).where(eq(claims.id, id));
      return { ok: false as const, status: 400 as const, error: "Invalid handover code." };
    }
    const [lost] = claim.lostItemId ? await tx.select().from(items).where(eq(items.id, claim.lostItemId)) : [];
    if (!lost || lost.type !== "LOST" || lost.userId !== claim.claimantId || item.type !== "FOUND") throw new HTTPException(409, { message: "Link the corresponding claimant-owned LOST report before handover." });
    if (item.status === "RETURNED" || lost.status === "RETURNED") throw new HTTPException(409, { message: "One of these reports is already resolved." });
    const competing = await tx.select().from(claims).where(and(eq(claims.status, "PENDING"), or(eq(claims.itemId, item.id), eq(claims.lostItemId, lost.id))));
    await tx.update(claims).set({ status: "COMPLETED", handoverCode: null, handoverCodeExpiresAt: null, updatedAt: now }).where(eq(claims.id, id));
    await tx.update(items).set({ step: 4, status: "RETURNED" }).where(inArray(items.id, [item.id, lost.id]));
    if (competing.length) {
      await tx.update(claims).set({ status: "REJECTED", handoverCode: null, handoverCodeExpiresAt: null,
        reviewerNote: "Another ownership claim completed the handover.", updatedAt: now }).where(inArray(claims.id, competing.map((other) => other.id)));
      await updateReportState(tx, competing.flatMap((other) => [other.itemId, other.lostItemId]));
      await tx.insert(notifications).values(competing.map((other) => ({
        id: `notif-${crypto.randomUUID()}`, userId: other.claimantId, title: "Verification Claim Rejected",
        message: "An associated item was returned through another ownership claim.", itemId: other.itemId, read: false, createdAt: now,
      })));
    }
    await tx.insert(notifications).values([...new Set([claim.claimantId, item.userId])].map((userId) => ({
      id: `notif-${crypto.randomUUID()}`, userId, title: "Handover Completed",
      message: "The item was returned. Both associated reports are now resolved.", itemId: item.id, read: false, createdAt: now,
    })));
    return { ok: true as const };
  });
  if (!result.ok) return c.json({ error: result.error }, result.status);
  return c.json({ ok: true, status: "RETURNED" });
});
