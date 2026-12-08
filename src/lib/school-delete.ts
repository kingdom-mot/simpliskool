import "server-only";
import { schoolEmails, teamEmail } from "@/lib/platform-mail";
import { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;
const BUCKETS = ["school-site", "school-logos", "learning"] as const;

/** Every file under `prefix` in a storage bucket (folders are walked one level at a time). */
async function filesUnder(
  admin: Admin,
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage
      .from(bucket)
      .list(prefix, { limit: 1000, offset });
    if (error || !data?.length) break;
    for (const item of data) {
      const path = `${prefix}/${item.name}`;
      if (item.id === null)
        out.push(...(await filesUnder(admin, bucket, path)));
      else out.push(path);
    }
    if (data.length < 1000) break;
  }
  return out;
}

/**
 * Deletes a school completely: its files, every record (the database removes linked rows with
 * the school), and the sign-ins of people who belonged to no other school.
 * The audit log keeps one line saying it happened.
 */
export async function deleteSchoolCompletely(
  admin: Admin,
  schoolId: string,
  by: { id: string | null; name: string },
) {
  const { data: school } = await admin
    .from("schools")
    .select("id, name")
    .eq("id", schoolId)
    .maybeSingle<{ id: string; name: string }>();
  if (!school) return { error: "School not found." };

  // People linked to the school, so their sign-ins can be removed if they have nowhere else to go.
  const [{ data: m }, { data: g }, { data: s }] = await Promise.all([
    admin
      .from("memberships")
      .select("user_id")
      .eq("school_id", schoolId)
      .returns<{ user_id: string }[]>(),
    admin
      .from("guardians")
      .select("user_id")
      .eq("school_id", schoolId)
      .returns<{ user_id: string }[]>(),
    admin
      .from("students")
      .select("user_id")
      .eq("school_id", schoolId)
      .not("user_id", "is", null)
      .returns<{ user_id: string }[]>(),
  ]);
  const people = [
    ...new Set(
      [...(m ?? []), ...(g ?? []), ...(s ?? [])].map((r) => r.user_id),
    ),
  ];

  let files = 0;
  for (const bucket of BUCKETS) {
    const paths = await filesUnder(admin, bucket, schoolId);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await admin.storage
        .from(bucket)
        .remove(paths.slice(i, i + 100));
      if (!error) files += Math.min(100, paths.length - i);
    }
  }

  const { error } = await admin.from("schools").delete().eq("id", schoolId);
  if (error)
    return { error: `The school couldn't be deleted: ${error.message}` };

  let accounts = 0;
  for (const uid of people) {
    const [a, b, c, d, e] = await Promise.all([
      admin
        .from("memberships")
        .select("id", { count: "exact", head: true })
        .eq("user_id", uid),
      admin
        .from("guardians")
        .select("id", { count: "exact", head: true })
        .eq("user_id", uid),
      admin
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("user_id", uid),
      admin
        .from("platform_team")
        .select("user_id", { count: "exact", head: true })
        .eq("user_id", uid),
      admin
        .from("group_members")
        .select("user_id", { count: "exact", head: true })
        .eq("user_id", uid),
    ]);
    if (!a.count && !b.count && !c.count && !d.count && !e.count) {
      const { error: delErr } = await admin.auth.admin.deleteUser(uid);
      if (!delErr) accounts++;
    }
  }

  await admin
    .from("platform_audit")
    .insert({
      actor_id: by.id,
      actor_name: by.name,
      action: "Deleted a school and all its data",
      kind: "access",
      school_id: null,
      school_name: school.name,
      detail: `${files} files and ${accounts} sign-ins removed`,
    });
  return { ok: true as const, name: school.name, files, accounts };
}

/**
 * Runs every day (see /api/cron/dispatch): deletes each school whose owner asked for it and whose
 * 30 days are up, then tells the owners and the team. A few at a time, so one run stays short.
 */
export async function deleteDueSchools(admin: Admin, limit = 3) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
  }).format(new Date());
  const { data: due } = await admin
    .from("school_deletion_requests")
    .select("school_id, delete_after, schools!inner(name, is_demo)")
    .is("cancelled_at", null)
    .lte("delete_after", today)
    .eq("schools.is_demo", false)
    .order("delete_after")
    .limit(limit)
    .returns<
      {
        school_id: string;
        delete_after: string;
        schools: { name: string; is_demo: boolean };
      }[]
    >();
  const done: string[] = [];
  for (const r of due ?? []) {
    // Owners' addresses first: their sign-ins may be removed with the school.
    const owners = await schoolEmails(admin, r.school_id, ["owner"]);
    const res = await deleteSchoolCompletely(admin, r.school_id, {
      id: null,
      name: "Automatic deletion (owner's request)",
    });
    if ("error" in res) continue;
    done.push(res.name);
    if (owners.length)
      await teamEmail(
        owners,
        `${res.name} has been deleted from Simpliskool`,
        `${res.name} has been deleted`,
        [
          "As you asked, every record your school had in Simpliskool has now been deleted: students, parents, staff, results, fees and files.",
          "Backup copies are removed as the backups expire, normally within 30 days. Thank you for using Simpliskool.",
        ],
      );
    const inbox = process.env.SUPPORT_EMAIL;
    if (inbox)
      await teamEmail(
        inbox,
        `${res.name} was deleted`,
        `${res.name} was deleted automatically`,
        [
          `Its owner asked 30 days ago. Removed: all records, ${res.files} files and ${res.accounts} sign-ins nobody else uses.`,
        ],
      );
  }
  return done;
}
