/**
 * A section heading followed by a hairline that runs to an optional aside —
 * a count, a range, or a link. The rule, not a card, is what separates one
 * section from the next.
 *
 * `size="lg"` is the 24px heading the long-form screens (scorer, report) use;
 * the default is the dashboard's 22px. On a phone the heading may wrap and the
 * aside shrinks, so a long role name or count never pushes past the viewport.
 */
function SectionHeading({ id, title, aside, size = "md", className = "" }) {
    const titleSize = size === "lg" ? "text-[22px] sm:text-[24px]" : "text-[20px] sm:text-[22px]"

    return (
        <div className={`mb-[var(--space-4)] flex items-baseline gap-[var(--space-3)] ${className}`}>
            <h2 id={id} className={`m-0 min-w-0 font-display font-semibold leading-[1.2] sm:whitespace-nowrap ${titleSize}`}>
                {title}
            </h2>
            <span className="h-px min-w-[var(--space-3)] flex-1 bg-[var(--color-divider)]" aria-hidden="true" />
            {aside && <span className="min-w-0 text-right text-[12px] text-[var(--text-55)]">{aside}</span>}
        </div>
    )
}

export default SectionHeading
