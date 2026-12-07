import "server-only";
import { db } from "./db";

/**
 * Protecting the driver database: before a booking, companies and agencies only see
 * "Alex T." (no surname, no contact details), must be verified to browse drivers,
 * agencies can't see drivers who opted out, and profile views are capped per day.
 */

export { shortName } from "./names";

/** Drivers this company has worked with (a booking that wasn't cancelled, or a permanent hire). */
export async function workedWith(companyId: string, driverIds: string[]) {
  if (!driverIds.length) return new Set<string>();
  const [bookings, hires] = await Promise.all([
    db.booking.findMany({ where: { companyId, driverId: { in: driverIds }, status: { not: "CANCELLED" } }, select: { driverId: true } }),
    db.application.findMany({ where: { job: { companyId, kind: "PERMANENT" }, driverId: { in: driverIds }, status: "ACCEPTED" }, select: { driverId: true } }),
  ]);
  return new Set([...bookings, ...hires].map((x) => x.driverId));
}

/** Drivers who applied to (or were invited to) one of this company's jobs — they've already "met". */
export async function inTouchWith(companyId: string, driverId: string) {
  return !!(await db.application.findFirst({ where: { driverId, job: { companyId } }, select: { id: true } }));
}

type Company = { id: string; verificationStatus: string; isAgency: boolean };

/** Only verified companies can search drivers, open profiles and send invites. */
export const canBrowseDrivers = (c: Company) => c.verificationStatus === "VERIFIED";

/** Prisma filter: drivers who chose not to be shown to agencies are hidden from agencies. */
export const visibleTo = (c: { isAgency: boolean }) => (c.isAgency ? { hideFromAgencies: false } : {});

/** Distinct driver profiles a company may open per 24 hours (excluding drivers they're already in touch with). */
export const DAILY_PROFILE_VIEWS = 60;

/** Records a profile view; returns false when the company is over today's limit. */
export async function recordProfileView(companyId: string, driverId: string) {
  const since = new Date(Date.now() - 24 * 3600000);
  const seen = await db.profileView.findMany({ where: { companyId, createdAt: { gte: since } }, select: { driverId: true }, distinct: ["driverId"] });
  if (seen.some((v) => v.driverId === driverId)) return true;
  if (seen.length >= DAILY_PROFILE_VIEWS) return false;
  await db.profileView.create({ data: { companyId, driverId } });
  return true;
}
