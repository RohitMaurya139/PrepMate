import { button } from "../../controls";

/**
 * Class sets shared by the builder's controls, on the design system's tokens.
 * The resume sheet itself is styled by templates/resume.css, never by these.
 *
 * Inputs use 16px text on phones (smaller text makes iOS zoom in on focus)
 * and every control keeps a 44px touch target below the `sm` breakpoint.
 */

export const FIELD =
  "w-full min-h-11 rounded-[4px] border border-[var(--color-divider)] bg-transparent px-[10px] py-[6px] text-base text-[var(--color-text)] caret-[var(--color-accent)] outline-none placeholder:text-[var(--text-50)] hover:border-[color-mix(in_srgb,var(--color-text)_45%,transparent)] focus-visible:border-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:text-[14px]";

// A field with a writing check against it: the ramp step carries it, the message beneath says why.
export const FIELD_ISSUE = "!border-[var(--color-accent-500)] focus-visible:!border-[var(--color-accent-700)]";

export const LABEL = "text-[11px] uppercase tracking-[0.08em] text-[var(--text-65)]";

export const HINT = "text-[12px] leading-[1.6] text-[var(--text-55)]";

export const ISSUE = "text-[12px] leading-[1.6] text-[var(--color-accent-800)]";

// The shared buttons, with the phone touch target restored on top.
const TOUCH = "max-sm:min-h-11";

export const BUTTON = `${button("secondary", "sm")} ${TOUCH}`;

export const PRIMARY_BUTTON = `${button("primary", "sm")} ${TOUCH}`;

export const GHOST_BUTTON = `${button("ghost", "sm")} ${TOUCH}`;

export const DANGER_BUTTON = `${button("danger", "sm")} ${TOUCH}`;

export const ICON_BUTTON =
  "inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--color-divider)] text-[var(--text-70)] hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)] hover:text-[var(--color-text)] disabled:cursor-not-allowed disabled:opacity-35 sm:h-[30px] sm:w-[30px]";

// Added to ICON_BUTTON for remove: the deepest accent step on hover, never red.
export const DANGER_ICON = "hover:bg-[color-mix(in_srgb,var(--color-accent-800)_10%,transparent)] hover:text-[var(--color-accent-800)]";

export const ADD_BUTTON =
  "flex min-h-11 w-full cursor-pointer items-center justify-center gap-[6px] rounded-[4px] border border-dashed border-[color-mix(in_srgb,var(--color-text)_30%,transparent)] px-[var(--space-3)] font-display text-[13px] font-semibold text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[38px]";

/** An error under a control: an accent rule and the deepest readable step, no red box. */
export const ALERT = "border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[13px] leading-[1.6] text-[var(--color-accent-800)]";

export const LINK = "font-semibold text-[var(--color-accent-700)] underline underline-offset-2";

/** The small uppercase chip that carries a status word: complete, in progress, a count. */
export const CHIP = "whitespace-nowrap rounded-[2px] border px-[7px] py-[2px] text-[11px] uppercase tracking-[0.08em]";
