import { NextResponse, type NextRequest } from "next/server";
import { homeForRole, SCHOOL_COOKIE, type Role } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Someone who belongs to just one school, with one role, goes straight in: this remembers the school
 * on this device and opens their home page, instead of showing a one-item "Choose where to go" page.
 */
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const to = (p: string) => NextResponse.redirect(new URL(p, req.url));
  if (!user) return to("/login");
  const { data } = await supabase.from("memberships").select("school_id, role").eq("user_id", user.id).returns<{ school_id: string; role: Role }[]>();
  if (!data || data.length !== 1) return to("/dashboard?choose=1");
  const res = to(homeForRole(data[0].role));
  res.cookies.set(SCHOOL_COOKIE, data[0].school_id, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 180 });
  return res;
}
