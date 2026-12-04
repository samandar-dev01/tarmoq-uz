import { redirect } from "next/navigation";
import { requirePageRole } from "@/lib/auth";
import { ADMIN_ACTIONS, CREATOR_ACTIONS, getAdminHistory, getAdminSummaries, type AdminAction, type AdminSummary } from "@/lib/adminActivity";
import { formatMoment, formatUZS } from "@/lib/format";
import { PROFILE_STATUS_LABEL, PROFILE_STATUS_STYLE } from "@/lib/orderUi";
import { isOwner } from "@/lib/owner";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card, tagClasses } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatTile } from "@/components/ui/StatTile";

export const metadata = { title: "Admin: statistika" };

const CREATOR_TILES: [AdminAction, string][] = [
  ["PROVIDER_APPROVE", "Tasdiqlagan ijodkorlar"],
  ["PROVIDER_REJECT", "Tuzatishga qaytargan"],
  ["PROVIDER_SUSPEND", "Toʻxtatgan"],
  ["PROVIDER_REINSTATE", "Qayta faollashtirgan"],
];

/** Everything else this admin has done, one small fact each; nothing for what they never did. */
function otherFacts(a: AdminSummary): string[] {
  return (Object.keys(ADMIN_ACTIONS) as AdminAction[])
    .filter((action) => !CREATOR_ACTIONS.includes(action) && (a.counts[action] ?? 0) > 0)
    .map((action) => {
      const sum = action === "PAYMENT_CONFIRMED" ? a.confirmedSum : action === "PAYOUT_PAID" ? a.payoutSum : 0;
      return `${ADMIN_ACTIONS[action]}: ${a.counts[action]} marta${sum ? ` (${formatUZS(sum)})` : ""}`;
    });
}

/**
 * For the owner alone: what each admin has done, and who verified whom. `?admin=<id>` keeps one admin's history,
 * `?all=1` shows every kind of action instead of only the decisions about creators.
 */
export default async function AdminActivity(props: { searchParams: Promise<{ admin?: string; all?: string; page?: string }> }) {
  const viewer = await requirePageRole("ADMIN");
  if (!isOwner(viewer)) redirect("/forbidden");

  const params = await props.searchParams;
  const showAll = params.all === "1";
  // Anything that is not a small whole number is the first page.
  const page = /^[1-9]\d{0,3}$/.test(params.page ?? "") ? Number(params.page) : 1;

  const admins = await getAdminSummaries();
  // An id that is nobody here shows everyone.
  const picked = admins.find((a) => a.id === params.admin);
  const history = await getAdminHistory({ adminId: picked?.id, creatorsOnly: !showAll, page });

  const href = (o: { admin?: string; all?: boolean; page?: number }) => {
    const query = [o.admin ? `admin=${encodeURIComponent(o.admin)}` : "", o.all ? "all=1" : "", (o.page ?? 1) > 1 ? `page=${o.page}` : ""].filter(Boolean).join("&");
    return `/admin/activity${query ? `?${query}` : ""}#tarix`;
  };

  return (
    <>
      <h1>Admin statistikasi</h1>
      <p className="mt-2 text-ink-soft">Har bir admin nima qilgani. Faqat saytdagi tugmalar orqali qilingan ishlar hisoblanadi.</p>

      <div className="mt-6 space-y-4">
        {admins.map((a) => {
          const facts = otherFacts(a);
          return (
            <Card key={a.id} data-testid="admin-stats">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{a.name}</span>
                {a.id === viewer.id && <span className={tagClasses("cobalt")}>Siz</span>}
                {!a.isAdmin && <span className={tagClasses("paper")}>Endi admin emas</span>}
                {!a.isActive && <span className={tagClasses("pomegranate")}>Faolsizlantirilgan</span>}
              </p>
              <p className="text-sm text-ink-soft">{a.email}</p>
              <p className="mt-1 text-sm text-ink-mute">
                Oxirgi marta saytda: {a.lastSeenAt ? formatMoment(a.lastSeenAt) : "hali kirmagan"}. Soʻnggi 30 kunda: {a.recent} ta harakat.
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {CREATOR_TILES.map(([action, label]) => (
                  <StatTile key={action} label={label} value={String(a.counts[action] ?? 0)} tone={action === "PROVIDER_APPROVE" ? "turquoise" : undefined} />
                ))}
              </dl>
              {facts.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {facts.map((f) => (
                    <li key={f} className={tagClasses("paper")}>{f}</li>
                  ))}
                </ul>
              )}
              <ButtonLink href={href({ admin: a.id, all: true })} variant="link" className="mt-3 inline-block text-sm">Harakatlarini koʻrish</ButtonLink>
            </Card>
          );
        })}
      </div>

      <h2 id="tarix" className="mt-8 scroll-mt-24 text-lg font-bold">
        {showAll ? "Barcha harakatlar" : "Kim kimni tasdiqlagan"}
        {picked && `: ${picked.name}`}
      </h2>
      <p className="mt-3 flex flex-wrap gap-2">
        <ButtonLink href={href({ admin: picked?.id })} variant="chip" aria-current={showAll ? undefined : "true"}>Ijodkorlar boʻyicha</ButtonLink>
        <ButtonLink href={href({ admin: picked?.id, all: true })} variant="chip" aria-current={showAll ? "true" : undefined}>Barcha harakatlar</ButtonLink>
        {picked && <ButtonLink href={href({ all: showAll })} variant="chip">Hamma adminlar</ButtonLink>}
      </p>

      <div className="mt-4 space-y-3">
        {history.rows.length === 0 ? (
          <EmptyState title="Hozircha yozuv yoʻq" />
        ) : (
          history.rows.map((r) => (
            <Card key={r.id} padding="sm" data-testid="activity-row">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p>
                    <span className="font-bold">{r.adminName}</span> · {r.label}
                  </p>
                  <p className="break-words text-ink-soft">
                    {r.href ? <ButtonLink href={r.href} prefetch={false} variant="link">{r.target}</ButtonLink> : r.target}
                  </p>
                  {r.note && <p className="text-sm text-ink-mute">{r.note}</p>}
                  <p className="mt-1 text-sm text-ink-mute">{formatMoment(r.at)}</p>
                </div>
                {r.status && (
                  <span className={`rounded-full border border-line px-3 py-1 text-xs font-bold ${PROFILE_STATUS_STYLE[r.status]}`}>
                    Hozir: {PROFILE_STATUS_LABEL[r.status]}
                  </span>
                )}
              </div>
            </Card>
          ))
        )}
      </div>

      {(page > 1 || history.hasOlder) && (
        <nav aria-label="Sahifalar" className="mt-6 flex flex-wrap items-center gap-3">
          {page > 1 && <ButtonLink href={href({ admin: picked?.id, all: showAll, page: page - 1 })} variant="secondary" size="sm">Oldingi sahifa</ButtonLink>}
          <span className="text-sm text-ink-mute">{page}-sahifa</span>
          {history.hasOlder && <ButtonLink href={href({ admin: picked?.id, all: showAll, page: page + 1 })} variant="secondary" size="sm">Keyingi sahifa</ButtonLink>}
        </nav>
      )}
    </>
  );
}
