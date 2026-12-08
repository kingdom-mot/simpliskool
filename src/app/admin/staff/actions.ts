"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isDemoRequest } from "@/lib/demo";
import { requireSchool, type Role } from "@/lib/auth";
import type { ActionState } from "@/components/forms";
import { SETUP_ROLES } from "@/components/admin";
import {
  inviteBySms,
  readVia,
  smsProblem,
  wantsEmail,
  wantsSms,
} from "@/lib/invites";
import {
  ensureSignIns,
  findOrCreateUser,
  normalizeEmail,
  normalizePhone,
} from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/admin";

const STAFF_ROLES = ["admin", "principal", "bursar", "teacher"] as const;
type StaffRole = (typeof STAFF_ROLES)[number];
const oops = "Something went wrong. Please try again.";

/** Owners and admins can give any staff role; principals can add teachers and bursars. */
function canGrant(by: Role, role: StaffRole) {
  if (by === "owner" || by === "admin") return true;
  return by === "principal" && (role === "teacher" || role === "bursar");
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "simpliskool.com";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Sends a sign-in link to someone who already has an account. Failures are ignored: they can still sign in with a code. */
async function sendSignInLink(email: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return;
  const client = createPlainClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await client.auth
    .signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${await origin()}/auth/callback`,
      },
    })
    .catch(() => null);
}

const inviteSchema = z.object({
  name: z.string().trim().min(2, "Enter their full name"),
  email: z.string().trim(),
  phone: z.string().trim(),
  role: z.enum(STAFF_ROLES),
});

const ROLE_WORD: Record<StaffRole, string> = {
  admin: "an admin",
  principal: "the principal",
  bursar: "the bursar",
  teacher: "a teacher",
};

export async function inviteStaff(
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const { supabase, school, membership } = await requireSchool(SETUP_ROLES);
  if (await isDemoRequest())
    return {
      error:
        "Adding people is switched off in the demo. In your own school they get an invite by email or text.",
    };
  const parsed = inviteSchema.safeParse({
    name: fd.get("name") ?? "",
    email: fd.get("email") ?? "",
    phone: fd.get("phone") ?? "",
    role: fd.get("role"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!canGrant(membership.role, d.role))
    return {
      error: "Only the owner or an admin can add admins and principals.",
    };
  const email = d.email ? normalizeEmail(d.email) : null;
  const phone = d.phone ? normalizePhone(d.phone) : null;
  if (d.email && !email) return { error: "That email doesn't look right." };
  if (d.phone && !phone)
    return {
      error:
        "That phone number doesn't look right. Use 11 digits, like 08031234567.",
    };
  if (!email && !phone)
    return {
      error:
        "Enter their phone number or email (or both), so they can sign in.",
    };
  const via = readVia(fd, email && phone ? "both" : email ? "email" : "sms");
  if (via === "email" && !email)
    return {
      error:
        "Add their email to send the invite by email, or choose text message.",
    };
  if (via === "sms" && !phone)
    return {
      error:
        "Add their phone number to send the invite by text, or choose email.",
    };

  const admin = createAdminClient();
  const lookup = async () => {
    if (email) {
      const { data } = await admin
        .from("profiles")
        .select("id")
        .ilike("email", email)
        .limit(1)
        .maybeSingle<{ id: string }>();
      if (data) return data.id;
    }
    if (phone) {
      const { data } = await admin
        .from("profiles")
        .select("id")
        .in("phone", [phone, phone.slice(1)])
        .limit(1)
        .maybeSingle<{ id: string }>();
      if (data) return data.id;
    }
    return null;
  };
  let userId = await lookup();
  let invitedByEmail = false;
  if (!userId && email && wantsEmail(via)) {
    // Supabase's own invite email, with a link straight in.
    const { data } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: d.name },
      redirectTo: `${await origin()}/auth/callback`,
    });
    userId = data?.user?.id ?? null;
    invitedByEmail = !!userId;
  }
  // No email invite (or it couldn't send): create the account; they sign in with a code.
  if (!userId)
    userId = await findOrCreateUser({ email, phone, fullName: d.name });
  if (!userId)
    return {
      error:
        "We couldn't create an account with those details. Please check them and try again.",
    };

  const { data: prof } = await admin
    .from("profiles")
    .select("full_name, email, phone")
    .eq("id", userId)
    .maybeSingle<{
      full_name: string | null;
      email: string | null;
      phone: string | null;
    }>();
  const patch: Record<string, string> = {};
  if (!prof?.full_name?.trim()) patch.full_name = d.name;
  if (phone && !prof?.phone) patch.phone = phone;
  if (email && !prof?.email) patch.email = email;
  if (Object.keys(patch).length)
    await admin.from("profiles").update(patch).eq("id", userId);
  // Both the phone and the email lead to this same account.
  await ensureSignIns(userId, email, phone);

  const { error: mErr } = await supabase
    .from("memberships")
    .insert({ school_id: school.id, user_id: userId, role: d.role });
  if (mErr) {
    if (mErr.code === "23505")
      return { error: `${d.name} is already a ${d.role} here.` };
    return { error: "You don't have permission to add that role." };
  }

  const sent: string[] = [];
  const notes: string[] = [];
  if (wantsEmail(via) && email) {
    if (!invitedByEmail) await sendSignInLink(email);
    sent.push("email");
  }
  if (wantsSms(via) && phone) {
    const r = await inviteBySms(
      school.id,
      school.name,
      phone,
      `as ${ROLE_WORD[d.role]}`,
    );
    if (r === "sent") sent.push("text message");
    else notes.push(`Text not sent: ${smsProblem(r)}`);
  }
  revalidatePath("/admin/staff");
  revalidatePath("/admin");
  const how = sent.length
    ? ` We've sent them an invite by ${sent.join(" and ")}.`
    : " They can sign in at simpliskool.com with their phone number or email.";
  return {
    ok: true,
    message: `${d.name} added as ${d.role}.${how}${notes.length ? ` ${notes.join(" ")}` : ""}`,
    at: Date.now(),
  };
}

export async function changeRole(
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const { supabase, school, membership, user } =
    await requireSchool(SETUP_ROLES);
  const userId = String(fd.get("user_id"));
  const from = String(fd.get("from")) as StaffRole;
  const to = String(fd.get("role")) as StaffRole;
  if (
    !z.string().uuid().safeParse(userId).success ||
    !STAFF_ROLES.includes(to) ||
    !STAFF_ROLES.includes(from)
  )
    return { error: oops };
  if (userId === user.id) return { error: "You can't change your own role." };
  if (from === to) return { ok: true, message: "No change.", at: Date.now() };
  if (!canGrant(membership.role, to) || !canGrant(membership.role, from))
    return {
      error: "Only the owner or an admin can change admins and principals.",
    };

  const { error: addErr } = await supabase
    .from("memberships")
    .insert({ school_id: school.id, user_id: userId, role: to });
  if (addErr && addErr.code !== "23505") return { error: oops };
  const { error: delErr } = await supabase
    .from("memberships")
    .delete()
    .eq("school_id", school.id)
    .eq("user_id", userId)
    .eq("role", from);
  if (delErr) return { error: oops };
  revalidatePath("/admin/staff");
  return { ok: true, message: "Role changed.", at: Date.now() };
}

export async function removeStaff(
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const { supabase, school, membership, user } =
    await requireSchool(SETUP_ROLES);
  const userId = String(fd.get("user_id"));
  if (!z.string().uuid().safeParse(userId).success) return { error: oops };
  if (userId === user.id) return { error: "You can't remove yourself." };
  const { data: roles } = await supabase
    .from("memberships")
    .select("role")
    .eq("school_id", school.id)
    .eq("user_id", userId);
  const staffRoles = (roles ?? [])
    .map((r) => r.role as Role)
    .filter((r) => r !== "parent" && r !== "student");
  if (staffRoles.includes("owner"))
    return { error: "The school owner can't be removed." };
  if (staffRoles.some((r) => !canGrant(membership.role, r as StaffRole)))
    return {
      error: "Only the owner or an admin can remove admins and principals.",
    };

  const { error } = await supabase
    .from("memberships")
    .delete()
    .eq("school_id", school.id)
    .eq("user_id", userId)
    .in("role", STAFF_ROLES as unknown as string[]);
  if (error) return { error: oops };
  // They no longer teach or lead classes here.
  await supabase
    .from("classes")
    .update({ class_teacher_id: null })
    .eq("school_id", school.id)
    .eq("class_teacher_id", userId);
  await supabase
    .from("class_subjects")
    .update({ teacher_id: null })
    .eq("school_id", school.id)
    .eq("teacher_id", userId);
  revalidatePath("/admin/staff");
  return { ok: true, message: "Removed from the school.", at: Date.now() };
}

export async function resendInvite(
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const { supabase, school } = await requireSchool(SETUP_ROLES);
  const userId = String(fd.get("user_id"));
  if (!z.string().uuid().safeParse(userId).success) return { error: oops };
  const { data: m } = await supabase
    .from("memberships")
    .select("role")
    .eq("school_id", school.id)
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle<{ role: StaffRole }>();
  if (!m) return { error: oops };
  const { data: p } = await supabase
    .from("profiles")
    .select("email, phone")
    .eq("id", userId)
    .maybeSingle<{ email: string | null; phone: string | null }>();
  const email = normalizeEmail(p?.email);
  const phone = normalizePhone(p?.phone);
  const via = readVia(fd);
  const sent: string[] = [];
  const notes: string[] = [];
  if (wantsEmail(via) && email) {
    await sendSignInLink(email);
    sent.push(`email (${email})`);
  }
  if (wantsSms(via) && phone) {
    const r = await inviteBySms(
      school.id,
      school.name,
      phone,
      `as ${ROLE_WORD[m.role] ?? "staff"}`,
    );
    if (r === "sent") sent.push("text message");
    else notes.push(`Text not sent: ${smsProblem(r)}`);
  }
  if (!sent.length)
    return {
      error:
        notes[0] ??
        (via === "sms"
          ? "This person has no phone number."
          : via === "email"
            ? "This person has no email address."
            : "This person has no email or phone number."),
    };
  return {
    ok: true,
    message: `Invite sent by ${sent.join(" and ")}.${notes.length ? ` ${notes.join(" ")}` : ""}`,
    at: Date.now(),
  };
}
