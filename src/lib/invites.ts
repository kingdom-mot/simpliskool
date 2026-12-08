import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  giveBackSmsCredit,
  schoolSender,
  sendSms,
  shortName,
  smsPages,
  smsReady,
  takeSmsCredit,
} from "@/lib/sms";

/** How the school wants to send an invite. "both" means every way it has for that person. */
export type Via = "email" | "sms" | "both";

export function readVia(fd: FormData, fallback: Via = "both"): Via {
  const v = String(fd.get("via") ?? "");
  return v === "email" || v === "sms" || v === "both" ? v : fallback;
}
export const wantsEmail = (via: Via) => via === "email" || via === "both";
export const wantsSms = (via: Via) => via === "sms" || via === "both";

export type SmsInvite =
  "sent" | "no-phone" | "not-ready" | "no-credit" | "failed";

/**
 * Texts someone how to sign in. Uses the school's SMS credit, like its other texts.
 * `who` finishes "you've been added to Simpliskool …", e.g. "to follow Tolu" or "as a teacher".
 */
export async function inviteBySms(
  schoolId: string,
  schoolName: string,
  phone: string | null,
  who: string,
): Promise<SmsInvite> {
  if (!phone) return "no-phone";
  if (!smsReady()) return "not-ready";
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://simpliskool.com")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  const text = `${shortName(schoolName)}: you've been added to Simpliskool ${who}. Sign in at ${site}/login with this phone number. We'll text you a code; no password needed.`;
  const admin = createAdminClient();
  const pages = smsPages(text);
  if (!(await takeSmsCredit(admin, schoolId, pages))) return "no-credit";
  const r = await sendSms(phone, text, await schoolSender(admin, schoolId));
  if (!r.ok) {
    await giveBackSmsCredit(admin, schoolId, pages);
    return r.skipped ? "not-ready" : "failed";
  }
  return "sent";
}

/** A plain sentence for what happened with a text invite that didn't go. */
export function smsProblem(r: SmsInvite): string | null {
  if (r === "sent") return null;
  if (r === "no-phone") return "There's no phone number to text.";
  if (r === "not-ready") return "Texts aren't switched on yet.";
  if (r === "no-credit")
    return "Not enough SMS credit. Buy more from Simpliskool.";
  return "The text didn't send. Please try again later.";
}
