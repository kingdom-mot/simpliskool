import { NDPC_REGISTRATION, ndpcRegistered } from "@/lib/legal";

const SHIELD = "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4";

/**
 * "Registered with the NDPC": Dream Savvy Solutions' registration as a data controller/processor of
 * major importance. Text only (no NDPC logo). Hidden automatically once the registration's end date passes.
 */
export function NdpcBadge({ variant = "chip", className = "" }: { variant?: "chip" | "card" | "line"; className?: string }) {
  if (!ndpcRegistered()) return null;
  const icon = (size: number) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={SHIELD} />
    </svg>
  );
  if (variant === "line")
    return (
      <p className={`flex items-center gap-2 text-sm ${className}`}>
        <span className="text-[#07665A]">{icon(16)}</span>
        <span>
          Registered with the Nigeria Data Protection Commission (NDPC) · Reg. no. {NDPC_REGISTRATION.id}
        </span>
      </p>
    );
  if (variant === "card")
    return (
      <div className={`flex items-start gap-4 rounded-[22px] border border-[#CDE9E2] bg-white p-5 ${className}`}>
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-[#E2F5F1] text-[#07665A]">{icon(24)}</span>
        <span>
          <span className="block text-[17px] font-extrabold text-brand-navy">Registered with the NDPC</span>
          <span className="mt-1 block text-[14px] leading-relaxed text-[#4A5A70]">
            Dream Savvy Solutions is registered with the Nigeria Data Protection Commission as a data controller and processor of major importance under the Nigeria Data Protection Act 2023. Reg. no. {NDPC_REGISTRATION.id}.
          </span>
        </span>
      </div>
    );
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border border-[#CDE9E2] bg-white/90 py-1.5 pl-2 pr-3.5 text-[13px] font-bold text-brand-navy shadow-sm ${className}`}>
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E2F5F1] text-[#07665A]">{icon(14)}</span>
      Registered with the NDPC
      <span className="font-semibold text-[#4A5A70]">· {NDPC_REGISTRATION.id}</span>
    </span>
  );
}
