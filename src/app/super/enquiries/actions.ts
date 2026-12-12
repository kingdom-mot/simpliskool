"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/forms";
import { logPlatform, requirePlatform } from "@/lib/platform";

/** Marks a website enquiry as contacted or closed (or reopens it), with an optional team note. */
export async function markEnquiry(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requirePlatform("enquiries");
  const id = String(fd.get("id") ?? "");
  const status = String(fd.get("status") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["new", "contacted", "closed"].includes(status)) return { error: "Choose an enquiry." };
  const note = String(fd.get("note") ?? "").trim().slice(0, 2000);
  const { data, error } = await ctx.admin
    .from("enquiries")
    .update({ status, handled_by: status === "new" ? null : ctx.user.id, handled_at: status === "new" ? null : new Date().toISOString(), ...(fd.has("note") ? { team_note: note || null } : {}) })
    .eq("id", id)
    .select("name, school")
    .maybeSingle<{ name: string; school: string | null }>();
  if (error || !data) return { error: "We couldn't save that." };
  await logPlatform(ctx, status === "new" ? "Reopened an enquiry" : status === "contacted" ? "Contacted an enquiry" : "Closed an enquiry", "other", null, `${data.name}${data.school ? `, ${data.school}` : ""}`);
  revalidatePath("/super/enquiries");
  return { ok: true, message: "Saved.", at: Date.now() };
}
