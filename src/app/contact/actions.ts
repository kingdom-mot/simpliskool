"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import type { ActionState } from "@/components/forms";
import { ENQUIRIES_EMAIL, WHATSAPP_DISPLAY } from "@/lib/contact";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { normalizeEmail, normalizePhone } from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/admin";

const ROLES = ["Proprietor or owner", "Principal or head teacher", "School administrator", "Bursar", "Teacher", "Parent", "Other"];
const PUPILS = ["Under 100", "100 to 300", "300 to 600", "600 to 1,000", "Over 1,000"];
const PREFERS = { whatsapp: "WhatsApp", call: "a phone call", email: "email" } as const;

const text = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

/** "Book a demo" and other messages from the website: saved, emailed to the team, followed up in the back office. */
export async function sendEnquiry(_prev: ActionState, fd: FormData): Promise<ActionState> {
  // A field people can't see: only automated spam fills it in. Pretend it worked.
  if (text(fd, "website", 200)) return { ok: true, message: "Thank you. We'll be in touch within one working day.", at: Date.now() };

  const name = text(fd, "name", 120);
  const school = text(fd, "school", 160) || null;
  const role = ROLES.includes(text(fd, "role", 60)) ? text(fd, "role", 60) : null;
  const phoneRaw = text(fd, "phone", 30);
  const emailRaw = text(fd, "email", 200);
  const pupils = PUPILS.includes(text(fd, "pupils", 30)) ? text(fd, "pupils", 30) : null;
  const prefersRaw = text(fd, "prefers", 20);
  const prefers = prefersRaw in PREFERS ? (prefersRaw as keyof typeof PREFERS) : null;
  const message = text(fd, "message", 2000) || null;
  const topic = text(fd, "topic", 20) === "question" ? "question" : "demo";

  if (name.length < 2) return { error: "Please tell us your name." };
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  const email = emailRaw ? normalizeEmail(emailRaw) : null;
  if (phoneRaw && !phone) return { error: "That phone number doesn't look right. Use 11 digits, like 08031234567." };
  if (emailRaw && !email) return { error: "That email address doesn't look right." };
  if (!phone && !email) return { error: "Give us a phone number or an email address so we can reply." };
  if (prefers === "email" && !email) return { error: "Add your email address, or choose WhatsApp or a call." };
  if ((prefers === "whatsapp" || prefers === "call") && !phone) return { error: "Add your phone number, or choose email." };

  // A one-way fingerprint of the sender's connection, only to stop floods. Never the address itself.
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim();
  const sender = ip ? createHash("sha256").update(`${ip}|${process.env.CRON_SECRET ?? "simpliskool"}`).digest("hex").slice(0, 32) : null;

  const admin = createAdminClient();
  if (sender) {
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await admin.from("enquiries").select("id", { count: "exact", head: true }).eq("sender_hash", sender).gte("created_at", since);
    if ((count ?? 0) >= 5) return { error: `You've sent several messages already. We'll reply soon, or WhatsApp us on ${WHATSAPP_DISPLAY}.` };
  }

  const { error } = await admin.from("enquiries").insert({ name, school, role, phone, email, pupils, prefers, message, topic, source: (h.get("referer") ?? "").slice(0, 200) || null, sender_hash: sender });
  if (error) console.error("enquiry insert failed", error.message); // still emailed below, so the request isn't lost

  const rows: [string, string | null][] = [
    ["Name", name],
    ["School", school],
    ["Role", role],
    ["Phone", phone],
    ["Email", email],
    ["Pupils", pupils],
    ["Prefers", prefers ? PREFERS[prefers] : null],
    ["Message", message],
  ];
  const inbox = process.env.SUPPORT_EMAIL || ENQUIRIES_EMAIL;
  const subject = `${topic === "demo" ? "Demo request" : "Question"} from ${name}${school ? `, ${school}` : ""}`;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://simpliskool.com";
  const bodyHtml = `<table style="border-collapse:collapse;font-size:15px">${rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:6px 16px 6px 0;color:#4A5A70;vertical-align:top">${k}</td><td style="padding:6px 0;color:#0F2A52;white-space:pre-wrap">${escapeHtml(String(v))}</td></tr>`)
    .join("")}</table><p style="margin-top:20px">${error ? "This one could not be saved in the back office, so reply from this email." : `<a href="${site}/super/enquiries">Open Enquiries in the back office</a>`}</p>`;
  const sent = await sendEmail({
    to: inbox,
    subject,
    html: emailLayout({ schoolName: "Simpliskool", colour: "#0F2A52", heading: subject, bodyHtml, footer: "Sent from the Book a demo page on simpliskool.com." }),
    text: `${subject}\n\n${rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${site}/super/enquiries`,
    replyTo: email,
  });
  if (error && !sent.ok) return { error: `We couldn't send your message just now. Please WhatsApp us on ${WHATSAPP_DISPLAY} or email ${ENQUIRIES_EMAIL}.` };

  const how = prefers ? PREFERS[prefers] : phone ? "WhatsApp or a call" : "email";
  return { ok: true, message: `Thank you, ${name.split(/\s+/)[0]}. We've got your message and will reach you by ${how} within one working day.`, at: Date.now() };
}
