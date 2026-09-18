/**
 * Interface controls shared by every redesigned screen, so a button or an input
 * looks the same wherever it appears. Class strings rather than components:
 * they sit on <button>, <a>, <Link> and <label> alike.
 *
 * Buttons follow the design system's .btn: Space Grotesk at 600, a 4px radius,
 * and a tint on hover rather than a scale. Primary is an accent outline — the
 * accent is a stroke in this system, never a large fill — with its label in
 * accent-700, because accent text at button size needs the darker step to meet
 * contrast on paper.
 */

const BASE =
    "inline-flex items-center justify-center gap-[6px] cursor-pointer whitespace-nowrap rounded-[4px] border font-display font-semibold leading-[1.2] no-underline disabled:cursor-not-allowed disabled:opacity-45"

const SIZES = {
    md: "min-h-[38px] px-[16px] py-[var(--space-2)] text-[14px]",
    sm: "min-h-[34px] px-[var(--space-3)] py-[6px] text-[13px]",
    xs: "min-h-[32px] px-[var(--space-3)] py-[6px] text-[12px]",
}

const KINDS = {
    primary:
        "border-[var(--color-accent)] text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_12%,transparent)] active:bg-[color-mix(in_srgb,var(--color-accent)_22%,transparent)]",
    secondary:
        "border-[var(--color-divider)] text-[var(--color-text)] hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)] active:bg-[color-mix(in_srgb,var(--color-text)_14%,transparent)]",
    ghost:
        "border-transparent !px-[var(--space-1)] text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_10%,transparent)]",
    // Destructive actions have no hue of their own in this system: the deepest
    // accent step plus the words on the button carry the weight.
    danger:
        "border-[var(--color-accent-800)] text-[var(--color-accent-800)] hover:bg-[color-mix(in_srgb,var(--color-accent-800)_10%,transparent)]",
}

// Every size grows to the 44px phone hit target below the sm breakpoint; the look above it is unchanged.
const PHONE_TARGET = "max-sm:min-h-11"

/** Class names for a button: kind is primary | secondary | ghost | danger, size md | sm | xs. */
export const button = (kind = "primary", size = "md") => `${BASE} ${SIZES[size] ?? SIZES.md} ${PHONE_TARGET} ${KINDS[kind] ?? KINDS.primary}`

/** A text input or select on paper. */
export const INPUT =
    "w-full min-h-[40px] max-sm:min-h-11 rounded-[4px] border border-[var(--color-divider)] bg-transparent px-[10px] py-[6px] text-[14px] text-[var(--color-text)] caret-[var(--color-accent)] outline-none hover:border-[color-mix(in_srgb,var(--color-text)_45%,transparent)] focus-visible:border-[var(--color-accent)] disabled:opacity-60 placeholder:text-[var(--text-50)]"

/** The small uppercase label above a field. */
export const FIELD_LABEL = "mb-[6px] block text-[11px] uppercase tracking-[0.08em] text-[var(--text-65)]"

/** A bordered panel on paper — the design's .card. */
export const PANEL = "rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]"

/** A notice that needs attention without alarm: an accent outline with a heavier left rule. */
export const NOTICE =
    "rounded-[4px] border border-[var(--color-accent-500)] border-l-[3px] border-l-[var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_7%,transparent)] px-[var(--space-4)] py-[var(--space-3)] text-[14px] leading-[1.7]"
