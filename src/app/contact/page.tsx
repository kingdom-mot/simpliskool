import type { Metadata } from "next";
import { SiteFooter } from "../SiteFooter";
import { SiteHeader } from "../SiteHeader";
import { ActionForm, SubmitButton } from "@/components/forms";
import { NdpcBadge } from "@/components/NdpcBadge";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { ENQUIRIES_EMAIL, WHATSAPP_DISPLAY, WHATSAPP_NUMBER, whatsapp } from "@/lib/contact";
import { sendEnquiry } from "./actions";

/** Rebuilt daily, so the NDPC badge disappears by itself if the registration isn't renewed. */
export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Book a demo · Simpliskool",
  description: "Book a free Simpliskool demo for your school. WhatsApp, call, email or send us a message and we'll reply within one working day.",
};

const ROLES = ["Proprietor or owner", "Principal or head teacher", "School administrator", "Bursar", "Teacher", "Parent", "Other"];
const PUPILS = ["Under 100", "100 to 300", "300 to 600", "600 to 1,000", "Over 1,000"];

function Glyph({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

const WAYS = [
  {
    t: "WhatsApp us",
    d: "Fastest. Chat with our team now.",
    v: WHATSAPP_DISPLAY,
    href: whatsapp("Hello Simpliskool, I'd like to book a demo for my school."),
    ext: true,
    icon: "M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5z",
    tint: "bg-[#E3F5EA] text-[#18713E]",
  },
  {
    t: "Call us",
    d: "Monday to Friday, 8am to 5pm.",
    v: WHATSAPP_DISPLAY,
    href: `tel:+${WHATSAPP_NUMBER}`,
    ext: false,
    icon: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z",
    tint: "bg-[#E8F0FB] text-brand-navy",
  },
  {
    t: "Email us",
    d: "We reply within one working day.",
    v: ENQUIRIES_EMAIL,
    href: `mailto:${ENQUIRIES_EMAIL}?subject=Simpliskool%20demo%20request`,
    ext: false,
    icon: "M4 4h16v16H4zM4 6l8 7 8-7",
    tint: "bg-[#FFF1D6] text-[#8A5A00]",
  },
];

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-white">
      <a href="#main" className="sk-skip">
        Skip to main content
      </a>
      <SiteHeader />
      <main id="main" className="bg-gradient-to-b from-[#FFF8EC] via-[#FFFCF7] to-white">
        <div className="mx-auto grid max-w-[1180px] gap-10 px-4 pb-20 pt-12 sm:px-6 md:pt-16 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
          <section aria-labelledby="contact-h" className="flex flex-col gap-6">
            <p className="text-[14px] font-bold uppercase tracking-[0.1em] text-[#07665A]">Book a demo</p>
            <h1 id="contact-h" className="text-[36px] font-extrabold leading-[1.08] tracking-[-0.03em] md:text-[48px]">
              See Simpliskool with your own school&apos;s setup.
            </h1>
            <p className="max-w-[520px] text-[17px] leading-relaxed text-[#4A5A70]">
              We&apos;ll walk you through admissions, attendance, results, fees and the parent app in about 30 minutes, online or at your school. Pick whichever way is easiest to reach us.
            </p>
            <ul className="flex flex-col gap-3">
              {WAYS.map((w) => (
                <li key={w.t}>
                  <a
                    href={w.href}
                    {...(w.ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="group flex items-center gap-4 rounded-[20px] border border-[#ECEFF4] bg-white p-4 transition-shadow hover:shadow-[0_18px_40px_-24px_rgba(15,42,82,0.4)]"
                  >
                    <span className={`flex h-12 w-12 flex-none items-center justify-center rounded-2xl ${w.tint}`}>
                      <Glyph d={w.icon} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-extrabold text-brand-navy">{w.t}</span>
                      <span className="block text-[14px] text-[#4A5A70]">{w.d}</span>
                    </span>
                    <span className="hidden text-[15px] font-bold text-[#07665A] sm:block">{w.v}</span>
                    <span className="text-[#9AA7B8] transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                      <Glyph d="M5 12h14M13 6l6 6-6 6" size={18} />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <NdpcBadge variant="card" />
          </section>

          <section aria-labelledby="form-h" className="rounded-[28px] border border-[#ECEFF4] bg-white p-6 shadow-[0_30px_70px_-40px_rgba(15,42,82,0.35)] md:p-8">
            <h2 id="form-h" className="text-[24px] font-extrabold">
              Or leave your details
            </h2>
            <p className="mt-1 text-[15px] text-[#4A5A70]">We&apos;ll get back to you within one working day.</p>
            <ActionForm action={sendEnquiry} className="mt-6 grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="topic" value="demo" />
              {/* Hidden from people; only automated spam fills this in. */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="c-website">Website</label>
                <input id="c-website" name="website" tabIndex={-1} autoComplete="off" />
              </div>
              <div>
                <label className="label" htmlFor="c-name">
                  Your name
                </label>
                <input id="c-name" name="name" className="sk-input" required maxLength={120} autoComplete="name" />
              </div>
              <div>
                <label className="label" htmlFor="c-school">
                  School name
                </label>
                <input id="c-school" name="school" className="sk-input" maxLength={160} autoComplete="organization" />
              </div>
              <div>
                <label className="label" htmlFor="c-phone">
                  Phone (WhatsApp if you have it)
                </label>
                <input id="c-phone" name="phone" type="tel" className="sk-input" maxLength={30} autoComplete="tel" placeholder="08031234567" aria-describedby="c-reach" />
              </div>
              <div>
                <label className="label" htmlFor="c-email">
                  Email
                </label>
                <input id="c-email" name="email" type="email" className="sk-input" maxLength={200} autoComplete="email" aria-describedby="c-reach" />
              </div>
              <p id="c-reach" className="-mt-2 text-[13px] text-[#4A5A70] sm:col-span-2">
                Give us at least one, so we can reply.
              </p>
              <div>
                <label className="label" htmlFor="c-role">
                  Your role
                </label>
                <select id="c-role" name="role" className="sk-input sk-select" defaultValue="">
                  <option value="">Choose…</option>
                  {ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="c-pupils">
                  Number of pupils
                </label>
                <select id="c-pupils" name="pupils" className="sk-input sk-select" defaultValue="">
                  <option value="">Choose…</option>
                  {PUPILS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </div>
              <fieldset className="sm:col-span-2">
                <legend className="label">How should we reach you?</legend>
                <div className="flex flex-wrap gap-2">
                  {[
                    ["whatsapp", "WhatsApp"],
                    ["call", "Phone call"],
                    ["email", "Email"],
                  ].map(([v, l], i) => (
                    <label key={v} htmlFor={`c-pref-${v}`} className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-[#DCE5F0] bg-white px-3 text-sm font-semibold text-brand-slate has-[:checked]:border-[#07665A] has-[:checked]:bg-[#E2F5F1]">
                      <input type="radio" id={`c-pref-${v}`} name="prefers" value={v} defaultChecked={i === 0} className="h-4 w-4 accent-[#07665A]" />
                      {l}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="c-message">
                  Anything you&apos;d like us to know? (optional)
                </label>
                <textarea id="c-message" name="message" rows={4} maxLength={2000} className="sk-input min-h-[110px] py-3" placeholder="For example: we have two campuses and want to collect fees online." />
              </div>
              <div className="sm:col-span-2">
                <SubmitButton className="s-btn w-full justify-center !bg-brand-teal-dark sm:w-auto" pending="Sending…">
                  Request my demo
                </SubmitButton>
              </div>
            </ActionForm>
            <p className="mt-4 text-[13px] text-[#4A5A70]">
              We only use these details to reply to you. See our{" "}
              <a href="/privacy" className="font-bold underline underline-offset-2">
                privacy policy
              </a>
              .
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
      <WhatsAppFloat />
    </div>
  );
}
