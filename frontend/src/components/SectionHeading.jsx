/**
 * A section heading followed by a hairline that runs to an optional aside —
 * a count, a range, or a link. The rule, not a card, is what separates one
 * section from the next.
 */
function SectionHeading({ id, title, aside, className = "" }) {
    return (
        <div className={`mb-[var(--space-4)] flex items-baseline gap-[var(--space-3)] ${className}`}>
            <h2 id={id} className="m-0 whitespace-nowrap text-[22px] font-semibold leading-[1.2]">
                {title}
            </h2>
            <span className="h-px flex-1 bg-[var(--color-divider)]" aria-hidden="true" />
            {/* Shrinks and wraps rather than pushing the row past a narrow viewport. */}
            {aside && <span className="min-w-0 text-right text-[12px] text-[var(--text-55)]">{aside}</span>}
        </div>
    )
}

export default SectionHeading
