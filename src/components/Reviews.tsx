import { dateOnly } from "@/lib/format";
import { Stars } from "./ui";
import { ActionForm, SubmitButton } from "./forms";
import { replyToReview, reportReview } from "@/app/reviews/actions";
import type { Tx } from "@/lib/tx";

type ReviewItem = {
  id: string;
  authorId: string;
  rating: number;
  comment: string | null;
  createdAt: Date;
  authorName: string;
  reply: string | null;
  replyAt: Date | null;
};

const REASONS: [string, string][] = [
  ["OFFENSIVE", "Offensive or abusive"],
  ["FAKE", "Fake / not about a real job"],
  ["PERSONAL_DATA", "Contains personal data"],
  ["WRONG_PERSON", "About someone else"],
  ["OTHER", "Other"],
];

/**
 * Public reviews. The person reviewed can reply publicly (once, editable); anyone signed in
 * except the author can report a review to our team.
 */
export function ReviewList({
  summary,
  tx = (s) => s,
  viewerId,
  subjectId,
  subjectName,
}: {
  tx?: Tx;
  summary: { average: number | null; count: number; reviews: ReviewItem[] };
  viewerId?: string;
  subjectId?: string;
  subjectName?: string;
}) {
  const isSubject = !!viewerId && viewerId === subjectId;
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="h2">{tx("Reviews")}</h2>
        <Stars value={summary.average} count={summary.count} size="lg" tx={tx} />
      </div>
      {isSubject && summary.reviews.length > 0 && (
        <p className="mt-2 text-xs text-slate-500">{tx("You can reply publicly to any review — keep it calm and factual. If a review breaks our rules, report it.")}</p>
      )}
      {summary.reviews.length ? (
        <ul className="mt-4 divide-y divide-slate-100">
          {summary.reviews.map((r) => (
            <li key={r.id} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">{r.authorName}</span>
                <span className="text-xs text-slate-400">{dateOnly(r.createdAt, tx.lang)}</span>
              </div>
              <Stars value={r.rating} tx={tx} />
              {r.comment && <p className="mt-1 text-sm text-slate-700">{r.comment}</p>}
              {r.reply && (
                <div className="mt-2 rounded-xl border-l-4 border-navy-700 bg-navy-50 px-3 py-2 text-sm">
                  <p className="text-xs font-semibold text-navy-900">💬 {tx("Response from {name}", { name: subjectName ?? "" })}</p>
                  <p className="mt-0.5 whitespace-pre-line text-slate-700">{r.reply}</p>
                </div>
              )}
              {viewerId && viewerId !== r.authorId && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                  {isSubject && (
                    <details className="w-full">
                      <summary className="cursor-pointer font-semibold text-navy-800">{r.reply ? tx("Edit your reply") : tx("Reply publicly")}</summary>
                      <ActionForm action={replyToReview} className="mt-2 space-y-2">
                        <input type="hidden" name="reviewId" value={r.id} />
                        <textarea name="reply" className="input min-h-20 text-sm" maxLength={600} required defaultValue={r.reply ?? ""} placeholder={tx("e.g. Thanks for the feedback — the delay was caused by…")} />
                        <SubmitButton className="btn-navy btn-sm" pendingText={tx("Saving…")}>
                          {tx("Post reply")}
                        </SubmitButton>
                      </ActionForm>
                    </details>
                  )}
                  <details className="w-full">
                    <summary className="cursor-pointer text-slate-400 hover:text-brand-600">🚩 {tx("Report review")}</summary>
                    <ActionForm action={reportReview} className="mt-2 space-y-2">
                      <input type="hidden" name="reviewId" value={r.id} />
                      <select name="reason" className="input text-sm" required defaultValue="">
                        <option value="" disabled>
                          {tx("Why are you reporting it?")}
                        </option>
                        {REASONS.map(([v, l]) => (
                          <option key={v} value={v}>
                            {tx(l)}
                          </option>
                        ))}
                      </select>
                      <textarea name="note" className="input min-h-16 text-sm" maxLength={500} placeholder={tx("Anything we should know? (optional)")} />
                      <p className="text-slate-500">{tx("We remove reviews that break our rules — not reviews that are just negative.")}</p>
                      <SubmitButton className="btn-outline btn-sm" pendingText={tx("Sending…")}>
                        {tx("Send report")}
                      </SubmitButton>
                    </ActionForm>
                  </details>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-500">{tx("No reviews yet. Reviews appear after completed jobs.")}</p>
      )}
    </section>
  );
}
