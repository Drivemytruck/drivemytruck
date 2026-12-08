import Link from "next/link";
import { getTx } from "@/lib/i18n";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireCompany } from "@/lib/session";
import { licenceLabel } from "@/lib/constants";
import { dateTime, money } from "@/lib/format";
import { Empty, Stat, StatusBadge, VerifyNotice } from "@/components/ui";
import { todayDate } from "@/lib/availability";
import { daysLeft, isLive } from "@/lib/jobs";
import { approxLocation, distanceMiles } from "@/lib/geo";
import { windowLabel } from "@/lib/availability";
import { DriversMapLoader } from "@/components/DriversMapLoader";
import { canBrowseDrivers, shortName, visibleTo } from "@/lib/privacy";

export const metadata: Metadata = { title: "Dashboard" };

export default async function CompanyHome() {
  const { tx, lang } = await getTx();
  const { company } = await requireCompany();
  const now = new Date();
  const [jobs, bookedThisMonth, availableToday] = await Promise.all([
    db.job.findMany({
      where: {
        companyId: company.id,
        OR: [
          { status: { in: ["OPEN", "FILLED"] } },
          { startAt: { gte: new Date(now.getTime() - 14 * 86400000) } },
        ],
      },
      include: {
        _count: { select: { applications: { where: { status: "APPLIED" } } } },
        booking: { include: { driver: { select: { fullName: true } } } },
      },
      orderBy: { startAt: "asc" },
      take: 50,
    }),
    db.booking.count({
      where: {
        companyId: company.id,
        createdAt: { gte: new Date(now.getFullYear(), now.getMonth(), 1) },
        status: { not: "CANCELLED" },
      },
    }),
    db.availability.count({
      where: { date: todayDate(), driver: { user: { suspended: false } } },
    }),
  ]);
  const open = jobs.filter((j) => j.status === "OPEN");
  const needsAction = jobs.filter(
    (j) => j.booking?.status === "CONFIRMED" && j.startAt < now,
  );

  // Drivers free on each of the next 7 days within the company's alert radius.
  const weekStart = todayDate();
  const weekRows = await db.availability.findMany({
    where: {
      date: {
        gte: weekStart,
        lt: new Date(weekStart.getTime() + 7 * 86400000),
      },
      driver: { user: { suspended: false }, ...visibleTo(company) },
    },
    select: {
      date: true,
      startTime: true,
      endTime: true,
      slot: true,
      rateAmount: true,
      rateType: true,
      driver: {
        select: {
          id: true,
          fullName: true,
          town: true,
          lat: true,
          lng: true,
          licenceClasses: true,
          verificationStatus: true,
          rateAmount: true,
        },
      },
    },
    orderBy: { date: "asc" },
  });
  const dayFmt = new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-GB", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart.getTime() + i * 86400000);
    const n = weekRows
      .filter((r) => r.date.getTime() === d.getTime())
      .filter((r) => {
        const dist = distanceMiles(company, r.driver);
        return dist == null || dist <= company.alertRadiusMiles;
      }).length;
    return {
      iso: d.toISOString().slice(0, 10),
      label: i === 0 ? tx("Today") : dayFmt.format(d),
      n,
    };
  });
  // One pin per driver free this week (their first free day), approximate location.
  const firstSlot = new Map<string, (typeof weekRows)[number]>();
  for (const r of weekRows) {
    if (
      r.driver.lat == null ||
      r.driver.lng == null ||
      firstSlot.has(r.driver.id)
    )
      continue;
    const dist = distanceMiles(company, r.driver);
    if (dist != null && dist > company.alertRadiusMiles) continue;
    firstSlot.set(r.driver.id, r);
  }
  const mapDrivers = [...firstSlot.values()].map((r) => {
    const rate =
      r.rateAmount != null
        ? money(r.rateAmount)
        : r.driver.rateAmount != null
          ? money(r.driver.rateAmount)
          : "";
    return {
      id: r.driver.id,
      ...approxLocation(r.driver.id, r.driver.lat!, r.driver.lng!),
      label: `${r.driver.fullName.split(" ")[0]} · ${dayFmt.format(r.date)}`,
      name: shortName(r.driver.fullName),
      info: `${r.driver.licenceClasses.map(licenceLabel).join(", ")}${r.driver.town ? ` · ${r.driver.town}` : ""}`,
      when: [dayFmt.format(r.date), tx(windowLabel(r)), rate]
        .filter(Boolean)
        .join(" · "),
      verified: r.driver.verificationStatus === "VERIFIED",
    };
  });

  return (
    <div className="page space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">
            {tx("Welcome back, {name}", { name: company.companyName })}
          </h1>
          <p className="muted">{tx("Find drivers. Keep moving.")}</p>
        </div>
        <Link href="/company/jobs/new" className="btn-primary">
          + {tx("Post a job")}
        </Link>
      </div>

      {!company.phone && (
        <div className="card border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{tx("Complete your company profile")}</p>
          <p className="mt-1">
            {tx(
              "Drivers are more likely to accept work from companies with a full, verified profile.",
            )}
          </p>
          <Link href="/company/profile" className="btn-navy btn-sm mt-3">
            {tx("Complete profile")}
          </Link>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Stat label={tx("Open jobs")} value={open.length} />
        <Stat
          label={tx("Drivers available today")}
          value={availableToday}
          href={`/company/drivers?date=${weekStart.toISOString().slice(0, 10)}`}
        />
        <Stat label={tx("Booked this month")} value={bookedThisMonth} />
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="h2">{tx("Drivers available this week")}</h2>
          <Link
            href="/company/drivers"
            className="text-sm font-semibold text-brand-600 underline"
          >
            {tx("See all")}
          </Link>
        </div>
        <div className="-mx-4 overflow-x-auto px-4 pb-1">
          <div className="flex gap-2">
            {week.map((w) => (
              <Link
                key={w.iso}
                href={`/company/drivers?date=${w.iso}`}
                className={`flex min-w-20 shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-center ${
                  w.n
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-white text-slate-400"
                }`}
              >
                <span className="text-xs">{w.label}</span>
                <span className="text-lg font-extrabold">{w.n}</span>
                <span className="text-[10px] opacity-80">
                  {tx(w.n === 1 ? "driver" : "drivers")}
                </span>
              </Link>
            ))}
          </div>
        </div>
        {!canBrowseDrivers(company) ? (
          <VerifyNotice tx={tx} />
        ) : (
          <div className="relative z-0">
            <DriversMapLoader
              home={
                company.lat != null && company.lng != null
                  ? { lat: company.lat, lng: company.lng }
                  : null
              }
              radiusMiles={company.alertRadiusMiles}
              labels={{
                open: tx("Open profile & invite →"),
                base: company.companyName,
              }}
              drivers={mapDrivers}
            />
          </div>
        )}
        <p className="text-xs text-slate-500">
          {tx(
            "Green pins are verified drivers. Locations are approximate to protect drivers' privacy.",
          )}
        </p>
      </section>

      {needsAction.length > 0 && (
        <section className="space-y-2">
          <h2 className="h2">⭐ {tx("Mark as done & review")}</h2>
          {needsAction.map((j) => (
            <Link
              key={j.id}
              href={`/bookings/${j.booking!.id}`}
              className="card flex items-center justify-between p-4 hover:border-navy-700"
            >
              <span>
                <span className="block font-semibold text-navy-900">
                  {j.booking!.driver.fullName}
                </span>
                <span className="text-sm text-slate-500">
                  {licenceLabel(j.licenceClass)} ·{" "}
                  {dateTime(j.booking?.agreedStartAt ?? j.startAt, lang)}
                </span>
              </span>
              <span className="btn-navy btn-sm">{tx("Complete")}</span>
            </Link>
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="h2">{tx("Your jobs")}</h2>
        {jobs.length ? (
          jobs.map((j) => (
            <Link
              key={j.id}
              href={`/company/jobs/${j.id}`}
              className="card flex items-center justify-between gap-3 p-4 hover:border-navy-700"
            >
              <div className="min-w-0">
                <p className="font-semibold text-navy-900">
                  {j.kind === "PERMANENT" && "🤝 "}
                  {licenceLabel(j.licenceClass)} · {j.town ?? j.postcode}
                </p>
                <p className="text-sm text-slate-500">
                  {j.kind === "PERMANENT"
                    ? `${tx("Permanent")} · ${j.schedule ?? ""}`
                    : dateTime(j.booking?.agreedStartAt ?? j.startAt, lang)}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {j.kind === "PERMANENT" && j.status === "OPEN" ? (
                    isLive(j) ? (
                      <span
                        className={`chip ${daysLeft(j.expiresAt) <= 3 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}
                      >
                        {tx("Live · {n}d left", { n: daysLeft(j.expiresAt) })}
                      </span>
                    ) : (
                      <span className="chip bg-slate-200 text-slate-700">
                        {tx("Expired — renew")}
                      </span>
                    )
                  ) : j.kind === "PERMANENT" && j.status === "FILLED" ? (
                    <span className="chip bg-emerald-50 text-emerald-700">
                      {tx("Hired")}
                    </span>
                  ) : (
                    <StatusBadge status={j.status} tx={tx} />
                  )}
                  {j.status === "OPEN" && j._count.applications > 0 && (
                    <span className="chip bg-brand-500 text-white">
                      {j.kind === "PERMANENT"
                        ? tx("{n} interested", { n: j._count.applications })
                        : tx(j._count.applications === 1 ? "{n} available driver" : "{n} available drivers", { n: j._count.applications })}
                    </span>
                  )}
                  {j.booking && j.status !== "CANCELLED" && (
                    <span className="chip bg-navy-50 text-navy-800">
                      {j.booking.driver.fullName}
                    </span>
                  )}
                </div>
              </div>
              <p className="shrink-0 text-lg font-extrabold text-navy-900">
                {money(j.payAmount)}
              </p>
            </Link>
          ))
        ) : (
          <Empty title={tx("No jobs yet")}>
            Post your first job — it takes under a minute.{" "}
            <Link
              href="/company/jobs/new"
              className="font-semibold text-brand-600 underline"
            >
              {tx("Post a job")}
            </Link>
          </Empty>
        )}
      </section>
    </div>
  );
}
