import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Pager, SearchBar } from "@/components/ListTools";
import { Box, LinkTabs, Stat, SuperShell } from "@/components/super";
import { Empty, Pill } from "@/components/ui";
import { linkTo, matches, pageNum, paginate, searchText } from "@/lib/paging";
import { lagosTime, requirePlatform } from "@/lib/platform";
import { markEnquiry } from "./actions";

export const metadata = { title: "Enquiries — Simpliskool back office" };

type Row = {
  id: string;
  created_at: string;
  name: string;
  school: string | null;
  role: string | null;
  phone: string | null;
  email: string | null;
  pupils: string | null;
  prefers: string | null;
  message: string | null;
  topic: string;
  status: string;
  team_note: string | null;
  handled_at: string | null;
  profiles: { full_name: string | null } | null;
};
const PREFERS: Record<string, string> = { whatsapp: "WhatsApp", call: "Phone call", email: "Email" };
const STATUS: Record<string, [string, "bad" | "warn" | "info" | "good"]> = { new: ["New", "bad"], contacted: ["Contacted", "info"], closed: ["Closed", "good"] };
const nowMs = () => Date.now();

export default async function SuperEnquiries(props: { searchParams: Promise<{ show?: string; q?: string; page?: string }> }) {
  const sp = await props.searchParams;
  const ctx = await requirePlatform("enquiries");
  const show = sp.show === "contacted" || sp.show === "closed" || sp.show === "all" ? sp.show : "new";
  const q = searchText(sp.q);
  const { data, error } = await ctx.admin
    .from("enquiries")
    .select("id, created_at, name, school, role, phone, email, pupils, prefers, message, topic, status, team_note, handled_at, profiles:handled_by(full_name)")
    .order("created_at", { ascending: false })
    .limit(2000)
    .returns<Row[]>();
  const all = data ?? [];
  const since = nowMs() - 30 * 864e5;
  const recent = all.filter((r) => Date.parse(r.created_at) >= since);
  const list = all.filter((r) => (show === "all" || r.status === show) && matches(q, r.name, r.school, r.phone, r.email, r.message, r.role));
  const pg = paginate(list, pageNum(sp.page), 20);
  const count = (s: string) => all.filter((r) => r.status === s).length;
  const href = (o: Record<string, string>) => linkTo("/super/enquiries", { show: show === "new" ? "" : show, q, ...o });
  const answered = recent.filter((r) => r.handled_at);
  const hours = answered.length ? answered.reduce((a, r) => a + (Date.parse(r.handled_at!) - Date.parse(r.created_at)) / 36e5, 0) / answered.length : null;

  return (
    <SuperShell ctx={ctx} active="enquiries" title="Enquiries and demos" sub="Messages from the Book a demo page on simpliskool.com. Each one is also emailed to the team. Reply within one working day, as the page promises.">
      {error && <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#8A1C1C]">Enquiries aren&apos;t set up yet. Run migration 0024 in Supabase.</p>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="New" value={String(count("new"))} sub="waiting for a reply" tone={count("new") ? "bad" : "plain"} />
        <Stat label="Last 30 days" value={String(recent.length)} sub={`${recent.filter((r) => r.topic === "demo").length} demo requests`} />
        <Stat label="Average time to reply" value={hours === null ? "—" : hours < 1 ? "Under 1 hour" : `${Math.round(hours)} hours`} sub="last 30 days" tone={hours !== null && hours <= 24 ? "good" : "plain"} />
        <Stat label="Schools" value={String(new Set(recent.map((r) => (r.school ?? "").trim().toLowerCase()).filter(Boolean)).size)} sub="different schools in 30 days" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <LinkTabs
          label="Show"
          current={show}
          tabs={[
            ["new", `New (${count("new")})`, href({ show: "" })],
            ["contacted", `Contacted (${count("contacted")})`, href({ show: "contacted" })],
            ["closed", `Closed (${count("closed")})`, href({ show: "closed" })],
            ["all", "All", href({ show: "all" })],
          ]}
        />
        <SearchBar id="enq-q" label="Search enquiries" placeholder="Name, school, phone or email" q={q} keep={{ show: show === "new" ? "" : show }} clearHref={linkTo("/super/enquiries", { show: show === "new" ? "" : show })} compact className="min-w-[280px] max-w-[520px] flex-1" />
      </div>
      <Box id="enq-list-h" title="Enquiries">
        {pg.rows.length ? (
          <ul className="flex flex-col gap-3">
            {pg.rows.map((r) => {
              const digits = r.phone?.replace(/\D/g, "") ?? "";
              const first = r.name.split(/\s+/)[0];
              return (
                <li key={r.id} id={`enq-${r.id}`} className="flex flex-col gap-2 rounded-xl border border-[#E3EAF3] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <strong className="text-[16px] text-[#1B2433]">{r.name}</strong>
                      {r.school && <span className="text-[15px] text-[#263449]">· {r.school}</span>}
                      <Pill kind={STATUS[r.status]?.[1] ?? "info"}>{STATUS[r.status]?.[0] ?? r.status}</Pill>
                    </span>
                    <span className="text-xs text-[#4A5A70]">{lagosTime(r.created_at)}</span>
                  </div>
                  <p className="text-sm text-[#263449]">
                    {[r.role, r.pupils ? `${r.pupils} pupils` : null, r.prefers ? `Prefers ${PREFERS[r.prefers] ?? r.prefers}` : null, r.topic === "demo" ? "Demo request" : "Question"].filter(Boolean).join(" · ")}
                  </p>
                  {r.message && <p className="whitespace-pre-line text-[15px] text-[#1B2433]">{r.message}</p>}
                  <div className="flex flex-wrap gap-2 text-sm">
                    {digits && (
                      <a className="s-btn2 !min-h-[40px]" href={`https://wa.me/${digits}?text=${encodeURIComponent(`Hello ${first}, this is Simpliskool. Thank you for your demo request${r.school ? ` for ${r.school}` : ""}.`)}`} target="_blank" rel="noopener noreferrer">
                        WhatsApp {r.phone}
                      </a>
                    )}
                    {r.phone && (
                      <a className="s-btn2 !min-h-[40px]" href={`tel:${r.phone}`}>
                        Call
                      </a>
                    )}
                    {r.email && (
                      <a className="s-btn2 !min-h-[40px]" href={`mailto:${r.email}?subject=${encodeURIComponent("Your Simpliskool demo")}`}>
                        Email {r.email}
                      </a>
                    )}
                  </div>
                  {r.team_note && (
                    <p className="rounded-lg bg-brand-cloud p-2 text-sm">
                      <strong>Team note:</strong> {r.team_note}
                    </p>
                  )}
                  {r.handled_at && (
                    <p className="text-xs text-[#4A5A70]">
                      {STATUS[r.status]?.[0]} by {r.profiles?.full_name?.trim() || "the team"}, {lagosTime(r.handled_at)}
                    </p>
                  )}
                  <div className="flex flex-wrap items-end gap-2">
                    {r.status !== "closed" ? (
                      <details>
                        <summary className="s-link cursor-pointer text-sm">{r.status === "new" ? "Mark contacted or closed…" : "Close…"}</summary>
                        <ActionForm action={markEnquiry} className="mt-2 flex w-[min(80vw,380px)] flex-col gap-2">
                          <input type="hidden" name="id" value={r.id} />
                          <label className="label" htmlFor={`en-${r.id}`}>
                            Note (optional)
                          </label>
                          <input id={`en-${r.id}`} name="note" className="sk-input" maxLength={2000} defaultValue={r.team_note ?? ""} placeholder="e.g. Demo booked for Tue 10am" />
                          <div className="flex flex-wrap gap-2">
                            {r.status === "new" && (
                              <SubmitButton className="s-btn2" name="status" value="contacted" pending="Saving…">
                                Mark contacted
                              </SubmitButton>
                            )}
                            <SubmitButton className="s-btn2" name="status" value="closed" pending="Saving…">
                              Close
                            </SubmitButton>
                          </div>
                        </ActionForm>
                      </details>
                    ) : (
                      <ActionForm action={markEnquiry}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="status" value="new" />
                        <SubmitButton className="s-link text-sm" pending="…">
                          Reopen
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>{q ? `No enquiries match “${q}”.` : show === "new" ? "No new enquiries." : "Nothing here yet."}</Empty>
        )}
        <Pager p={pg} href={(n) => href({ page: String(n) })} label="Enquiry pages" />
      </Box>
      <p className="text-sm text-[#4A5A70]">
        These come from <Link href="/contact" className="underline">simpliskool.com/contact</Link>. Delete enquiries that never became schools after 12 months.
      </p>
    </SuperShell>
  );
}
