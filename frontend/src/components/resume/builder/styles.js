/**
 * Tailwind class sets shared by the builder's controls. The resume sheet
 * itself is styled by templates/resume.css, never by these.
 *
 * Inputs use 16px text on phones (smaller text makes iOS zoom in on focus)
 * and every control keeps a 44px touch target below the `sm` breakpoint.
 */

export const FIELD =
  "w-full min-h-11 rounded-lg border border-black/20 bg-white px-3 py-2 text-base text-[#0A0A0A] shadow-[0_1px_2px_rgba(0,0,0,0.04)] outline-none transition-colors placeholder:text-black/35 focus:border-black/70 focus:ring-2 focus:ring-black/10 disabled:cursor-not-allowed disabled:bg-black/[0.03] disabled:text-black/40 sm:min-h-10 sm:text-sm";

export const FIELD_ISSUE = "border-amber-500 focus:border-amber-600 focus:ring-amber-500/20";

export const LABEL = "text-xs font-semibold text-black/70";

export const HINT = "text-xs leading-5 text-black/50";

export const ISSUE = "text-xs leading-5 text-amber-800";

export const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-black/15 bg-white px-3 text-sm font-medium text-black/70 transition hover:border-black/35 hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9";

export const PRIMARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-black px-3.5 text-sm font-semibold text-white transition hover:bg-[#1f1f1f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9";

export const ICON_BUTTON =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-black/45 transition hover:bg-black/5 hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 disabled:cursor-not-allowed disabled:opacity-30 sm:h-8 sm:w-8";

export const ADD_BUTTON =
  "flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-black/20 px-3 text-sm text-black/60 transition hover:border-black/45 hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 disabled:cursor-not-allowed disabled:opacity-50";
