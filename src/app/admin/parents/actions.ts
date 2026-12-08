"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SETUP_ROLES } from "@/components/admin";
import type { ActionState } from "@/components/forms";
import { isDemoRequest } from "@/lib/demo";
import { requireSchool } from "@/lib/auth";
import {
  inviteBySms,
  readVia,
  smsProblem,
  wantsEmail,
  wantsSms,
  type Via,
} from "@/lib/invites";
import { findOrCreateUser, normalizeEmail, normalizePhone } from "@/lib/people";
import { emailFromSchool } from "@/lib/school-email";

const uuid = z.string().uuid();
type Ctx = Awaited<ReturnType<typeof requireSchool>>;

/** Emails one parent how to sign in. */
async function inviteByEmail(
  ctx: Ctx,
  parent: {
    id: string;
    name: string | null;
    email: string | null;
    children: string[];
  },
) {
  if (!parent.email || parent.email.endsWith("@students.simpliskool.com"))
    return "no-email" as const;
  const kids = parent.children.length
    ? parent.children.join(" and ")
    : "your child";
  const r = await emailFromSchool(ctx.school.id, {
    to: parent.email,
    heading: `Join ${ctx.school.name} on Simpliskool`,
    paragraphs: [
      `Dear ${parent.name?.split(/\s+/)[0] || "parent"},`,
      `${ctx.school.name} uses Simpliskool to share attendance, results, fees and school news. You can follow ${kids} from your phone.`,
      `To sign in, open the link below and enter this email address (${parent.email}). We'll send you a code; there's no password to remember.`,
    ],
    button: { label: "Open the parent app", href: "/login" },
  });
  if (!r.ok) return r.skipped ? ("skipped" as const) : ("failed" as const);
  return "sent" as const;
}

type Who = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  children: string[];
};

/** Invites one parent by email, text or both, and records the invite if any of it went. */
async function invite(ctx: Ctx, parent: Who, via: Via) {
  const email = wantsEmail(via) ? await inviteByEmail(ctx, parent) : null;
  const kids = parent.children.length
    ? parent.children.join(" and ")
    : "your child";
  const sms = wantsSms(via)
    ? await inviteBySms(
        ctx.school.id,
        ctx.school.name,
        normalizePhone(parent.phone),
        `to follow ${kids}`,
      )
    : null;
  const sent = email === "sent" || sms === "sent";
  if (sent)
    await ctx.supabase
      .from("parent_invites")
      .upsert(
        {
          school_id: ctx.school.id,
          user_id: parent.id,
          sent_at: new Date().toISOString(),
          sent_by: ctx.user.id,
        },
        { onConflict: "school_id,user_id" },
      );
  return { email, sms, sent };
}

/** "Invite sent by email and text." or the reason it didn't go. */
function describe(
  name: string,
  r: Awaited<ReturnType<typeof invite>>,
  via: Via,
) {
  const how = [
    r.email === "sent" && "email",
    r.sms === "sent" && "text message",
  ]
    .filter(Boolean)
    .join(" and ");
  const problems = [
    wantsEmail(via) &&
      r.email !== "sent" &&
      (r.email === "no-email"
        ? "there's no email address"
        : "the email didn't send"),
    wantsSms(via) &&
      r.sms &&
      r.sms !== "sent" &&
      smsProblem(r.sms)?.replace(/\.$/, "").toLowerCase(),
  ].filter(Boolean) as string[];
  if (r.sent)
    return {
      ok: true as const,
      message: `Invite sent to ${name} by ${how}.${problems.length ? ` Not sent another way: ${problems.join("; ")}.` : ""}`,
    };
  return {
    ok: false as const,
    message: `Invite not sent to ${name}: ${problems.join("; ") || "nothing to send"}.`,
  };
}

type Parent = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  joined: boolean;
  invited_at: string | null;
  children: { name: string }[];
};

export async function inviteParent(
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const ctx = await requireSchool(SETUP_ROLES);
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "Something went wrong." };
  const via = readVia(fd);
  const { data } = await ctx.supabase.rpc("parent_list", {
    p_school: ctx.school.id,
  });
  const p = ((data as Parent[] | null) ?? []).find((x) => x.id === id.data);
  if (!p) return { error: "Parent not found." };
  const r = await invite(
    ctx,
    {
      id: p.id,
      name: p.name,
      email: p.email,
      phone: p.phone,
      children: p.children.map((c) => c.name),
    },
    via,
  );
  revalidatePath("/admin/parents");
  const d = describe(p.name, r, via);
  return d.ok
    ? { ok: true, message: d.message, at: Date.now() }
    : { error: d.message };
}

export async function inviteAllParents(
  _prev?: ActionState,
  fd?: FormData,
): Promise<ActionState> {
  const ctx = await requireSchool(SETUP_ROLES);
  const via = fd ? readVia(fd) : "both";
  const { data } = await ctx.supabase.rpc("parent_list", {
    p_school: ctx.school.id,
  });
  const todo = ((data as Parent[] | null) ?? []).filter(
    (p) => !p.joined && !p.invited_at,
  );
  if (!todo.length)
    return {
      ok: true,
      message: "Every parent has already been invited or has joined.",
      at: Date.now(),
    };
  let sent = 0;
  let byEmail = 0;
  let byText = 0;
  let cantReach = 0;
  let noCredit = false;
  let textsOff = false;
  for (const p of todo) {
    const r = await invite(
      ctx,
      {
        id: p.id,
        name: p.name,
        email: p.email,
        phone: p.phone,
        children: p.children.map((c) => c.name),
      },
      via,
    );
    if (r.sent) sent++;
    else cantReach++;
    if (r.email === "sent") byEmail++;
    if (r.sms === "sent") byText++;
    if (r.sms === "no-credit") noCredit = true;
    if (r.sms === "not-ready") textsOff = true;
  }
  revalidatePath("/admin/parents");
  const how = [byEmail && `${byEmail} by email`, byText && `${byText} by text`]
    .filter(Boolean)
    .join(", ");
  const extra = [
    cantReach &&
      `${cantReach} couldn't be reached ${via === "email" ? "by email (no address)" : via === "sms" ? "by text (no phone number)" : "(no email or phone that works)"}`,
    noCredit && "SMS credit ran out",
    textsOff && "texts aren't switched on yet",
  ]
    .filter(Boolean)
    .join("; ");
  return {
    ok: true,
    message: `Invites sent to ${sent} parent${sent === 1 ? "" : "s"}${how ? ` (${how})` : ""}.${extra ? ` ${extra[0].toUpperCase()}${extra.slice(1)}.` : ""}`,
    at: Date.now(),
  };
}

export async function addParent(
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const ctx = await requireSchool(SETUP_ROLES);
  if (await isDemoRequest())
    return {
      error:
        "Adding people is switched off in the demo. In your own school they get an invite by email or text.",
    };
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2) return { error: "Enter the parent's full name." };
  const phoneRaw = String(fd.get("phone") ?? "").trim();
  const emailRaw = String(fd.get("email") ?? "").trim();
  const phone = normalizePhone(phoneRaw);
  const email = normalizeEmail(emailRaw);
  if (!phone && !email)
    return {
      error: "Enter the parent's phone number or email, so they can sign in.",
    };
  if (phoneRaw && !phone)
    return {
      error:
        "That phone number doesn't look right. Use 11 digits, like 08031234567.",
    };
  if (emailRaw && !email) return { error: "That email doesn't look right." };
  const studentId = uuid.safeParse(fd.get("student_id"));
  if (!studentId.success) return { error: "Choose their child." };
  const { data: st } = await ctx.supabase
    .from("students")
    .select("id, first_name")
    .eq("id", studentId.data)
    .eq("school_id", ctx.school.id)
    .maybeSingle<{ id: string; first_name: string }>();
  if (!st) return { error: "Choose their child." };
  const userId = await findOrCreateUser({ email, phone, fullName: name });
  if (!userId)
    return {
      error:
        "We couldn't create an account for this parent. Please check the details.",
    };
  const { error: mErr } = await ctx.supabase
    .from("memberships")
    .upsert(
      { school_id: ctx.school.id, user_id: userId, role: "parent" },
      { onConflict: "school_id,user_id,role", ignoreDuplicates: true },
    );
  const rel =
    String(fd.get("relationship") ?? "")
      .trim()
      .slice(0, 30) || null;
  const { error: gErr } = await ctx.supabase
    .from("guardians")
    .upsert(
      {
        school_id: ctx.school.id,
        student_id: st.id,
        user_id: userId,
        relationship: rel,
      },
      { onConflict: "student_id,user_id", ignoreDuplicates: true },
    );
  if (mErr || gErr)
    return { error: "We couldn't link this parent. Please try again." };
  let note = "";
  const send = String(fd.get("via") ?? "none");
  if (send !== "none") {
    const via = readVia(fd);
    const r = await invite(
      ctx,
      { id: userId, name, email, phone, children: [st.first_name] },
      via,
    );
    note = ` ${describe(name.split(/\s+/)[0], r, via).message}`;
  }
  revalidatePath("/admin/parents");
  revalidatePath(`/admin/students/${st.id}`);
  return {
    ok: true,
    message: `${name} added as ${st.first_name}'s parent.${note}`,
    at: Date.now(),
  };
}
