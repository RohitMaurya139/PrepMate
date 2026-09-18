/**
 * One cell in the dashboard's figures band — not a card.
 *
 * The four black glass cards became a single ruled band, so each cell is just
 * a label, a tabular figure and a line of context, with the rule between cells
 * drawn by the band.
 */
function Statbox({ label, value, suffix, sub, accentSub = false }) {
    return (
        <div className="border-[var(--color-divider)] px-[var(--space-5)] py-[var(--space-4)] [&:not(:last-child)]:border-r">
            <p className="m-0 mb-[6px] text-[11px] uppercase tracking-[0.08em] text-[var(--text-55)]">{label}</p>

            <p className="tnum m-0 font-display text-[34px] font-normal leading-none">
                {value}
                {suffix && <span className="text-[17px] text-[var(--text-50)]">{suffix}</span>}
            </p>

            {sub && (
                <p
                    className={`m-0 mt-[6px] text-[12px] ${
                        accentSub ? "text-[var(--color-accent-700)]" : "text-[var(--text-55)]"
                    }`}
                >
                    {sub}
                </p>
            )}
        </div>
    )
}

export default Statbox
