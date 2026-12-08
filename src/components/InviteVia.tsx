/** "Send the invite by": email, text message or both (and, when adding someone, "not now"). */
export function InviteVia({
  id,
  defaultValue = "both",
  allowNone = false,
  legend = "Send the invite by",
}: {
  id: string;
  defaultValue?: "email" | "sms" | "both" | "none";
  allowNone?: boolean;
  legend?: string;
}) {
  const opts: [string, string][] = [
    ["both", "Email and text"],
    ["email", "Email"],
    ["sms", "Text message"],
    ...(allowNone ? ([["none", "Don't send yet"]] as [string, string][]) : []),
  ];
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {opts.map(([v, l]) => (
          <label
            key={v}
            htmlFor={`${id}-${v}`}
            className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-[#DCE5F0] bg-white px-3 text-sm font-semibold text-brand-slate has-[:checked]:border-c1 has-[:checked]:bg-[#EEF3F9]"
          >
            <input
              type="radio"
              id={`${id}-${v}`}
              name="via"
              value={v}
              defaultChecked={v === defaultValue}
              className="h-4 w-4 accent-[var(--c1,#173B70)]"
            />
            {l}
          </label>
        ))}
      </div>
      <p className="text-[13px] text-[#4A5A70]">
        Texts use the school&apos;s SMS credit. &ldquo;Email and text&rdquo;
        sends each one the person has.
      </p>
    </fieldset>
  );
}

/** A compact version for a table row: a small menu next to the button. Only offers what the person has. */
export function InviteViaSelect({
  id,
  label,
  hasEmail,
  hasPhone,
}: {
  id: string;
  label: string;
  hasEmail: boolean;
  hasPhone: boolean;
}) {
  const opts: [string, string][] = [
    ...(hasEmail && hasPhone
      ? ([["both", "Email and text"]] as [string, string][])
      : []),
    ...(hasEmail ? ([["email", "Email"]] as [string, string][]) : []),
    ...(hasPhone ? ([["sms", "Text"]] as [string, string][]) : []),
  ];
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        name="via"
        className="sk-input sk-select !min-h-[40px] py-1.5 text-sm"
        defaultValue={opts[0]?.[0]}
      >
        {opts.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </>
  );
}
