"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { contactDetailsError } from "@/lib/contact-guard";
import { addNotification } from "@/lib/notify";
import { makeTx } from "@/lib/tx";
import { getTx } from "@/lib/i18n";
import type { ActionState } from "@/components/forms";

const T = async (s: string, v?: Record<string, string | number>) => (await getTx()).tx(s, v);

const REPORT_REASONS = ["OFFENSIVE", "FAKE", "PERSONAL_DATA", "WRONG_PERSON", "OTHER"] as const;

/** Public profile path of whoever a review is about. */
async function profilePath(userId: string) {
  const u = await db.user.findUnique({ where: { id: userId }, select: { driver: { select: { id: true } }, company: { select: { id: true } } } });
  return u?.driver ? `/drivers/${u.driver.id}` : u?.company ? `/companies/${u.company.id}` : "/";
}

/** The person reviewed can post one public reply (and edit it). */
export async function replyToReview(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const review = await db.review.findUnique({ where: { id: String(fd.get("reviewId")) } });
  if (!review || review.subjectId !== user.id) return { error: await T("You can only reply to reviews about you.") };
  const text = String(fd.get("reply") ?? "").trim();
  if (text.length < 2) return { error: await T("Write a short reply.") };
  if (text.length > 600) return { error: await T("Replies can be up to 600 characters.") };
  const bad = contactDetailsError(text);
  if (bad) return { error: await T(bad) };
  const first = !review.reply;
  await db.review.update({ where: { id: review.id }, data: { reply: text, replyAt: new Date() } });
  if (first) {
    const author = await db.user.findUnique({ where: { id: review.authorId }, select: { locale: true } });
    const me = await db.user.findUnique({ where: { id: user.id }, select: { driver: { select: { fullName: true } }, company: { select: { companyName: true } } } });
    const tx = makeTx(author?.locale === "pl" ? "pl" : "en");
    const name = me?.company?.companyName ?? me?.driver?.fullName.split(" ")[0] ?? "";
    await addNotification(review.authorId, { icon: "💬", title: tx("{name} replied to your review", { name }), link: await profilePath(user.id) });
  }
  revalidatePath(await profilePath(user.id));
  return { ok: await T("Reply posted.") };
}

/** Anyone signed in (except the author) can flag a review for our team to check. */
export async function reportReview(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const review = await db.review.findUnique({ where: { id: String(fd.get("reviewId")) } });
  if (!review || review.authorId === user.id) return { error: await T("You can't report this review.") };
  const reason = String(fd.get("reason"));
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) return { error: await T("Choose a reason.") };
  const note = String(fd.get("note") ?? "").trim().slice(0, 500) || null;
  await db.reviewReport.upsert({
    where: { reviewId_reporterId: { reviewId: review.id, reporterId: user.id } },
    create: { reviewId: review.id, reporterId: user.id, reason, note },
    update: { reason, note, status: "OPEN", resolvedAt: null },
  });
  return { ok: await T("Thanks — our team will check this review. We'll let you know the outcome.") };
}
