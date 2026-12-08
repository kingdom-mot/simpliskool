import { NextResponse } from "next/server";
import { sendSms } from "@/lib/sms";
import { verifyWebhook } from "@/lib/webhook-signature";

/**
 * Supabase "Send SMS" auth hook: Supabase calls this when someone asks for a sign-in code by text,
 * and we send it through Termii from the "Simpliskool" sender.
 *
 * Set up in Supabase: Authentication → Hooks → Send SMS → HTTPS, URL https://simpliskool.com/api/auth/sms-hook,
 * then generate a secret and put it in Vercel as SUPABASE_SMS_HOOK_SECRET (it looks like "v1,whsec_…").
 *
 * Every request is signed by Supabase (Standard Webhooks). Unsigned, wrongly signed or stale requests are
 * refused, so nobody else can use this to send texts. The code itself is never logged or stored.
 */
export const runtime = "nodejs";

function err(status: number, message: string) {
  return NextResponse.json(
    { error: { http_code: status, message } },
    { status },
  );
}

export async function POST(req: Request) {
  const secret = process.env.SUPABASE_SMS_HOOK_SECRET;
  if (!secret) return err(500, "SMS sign-in isn't set up yet.");
  const body = await req.text();
  const ok = verifyWebhook(
    secret,
    req.headers.get("webhook-id") ?? "",
    req.headers.get("webhook-timestamp") ?? "",
    req.headers.get("webhook-signature") ?? "",
    body,
  );
  if (!ok) return err(401, "Not allowed.");

  let payload: {
    user?: { phone?: string | null };
    sms?: { otp?: string | null };
  };
  try {
    payload = JSON.parse(body);
  } catch {
    return err(400, "Bad request.");
  }
  const phone = String(payload.user?.phone ?? "").trim();
  const otp = String(payload.sms?.otp ?? "").trim();
  if (!phone || !/^\d{4,10}$/.test(otp)) return err(400, "Bad request.");

  const to = phone.startsWith("+") ? phone : `+${phone}`;
  const res = await sendSms(
    to,
    `Your Simpliskool sign-in code is ${otp}. It expires in 10 minutes. Do not share this code with anyone.`,
    process.env.TERMII_SENDER_ID || "Simpliskool",
  );
  if (!res.ok) {
    // Supabase shows this message to the person signing in, so keep it plain.
    console.error(
      "sms-hook: send failed",
      res.skipped ? "skipped" : "error",
      res.error?.slice(0, 120),
    );
    return err(
      res.skipped ? 503 : 502,
      "We couldn't send the text. Please try again, or sign in with your email.",
    );
  }
  return NextResponse.json({});
}
