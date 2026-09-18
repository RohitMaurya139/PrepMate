import { bandNote, formatDay, scoreDelta, topFixCount } from './reportView'

const WORDS = ["", "one", "two", "three", "four", "five"]

/**
 * The score band: full-bleed ink, the score at 96px, the band name, the
 * verdict, and what fixing buys.
 *
 * It replaces a coloured progress ring whose colour carried the band — violet,
 * emerald, amber or red. The band is now a word in accent-200, so the
 * BAND_COLOURS map, and the ring, are gone.
 */
function Figure({ label, value, note }) {
    return (
        <div>
            <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.08em] text-[var(--ink-text-55)]'>{label}</p>
            <p className='tnum m-0 font-display text-[28px] leading-none'>
                {value}
                {note && <span className='ml-[6px] text-[14px] text-[var(--color-accent-300)]'>{note}</span>}
            </p>
        </div>
    )
}

function ScoreHero({ report }) {
    const delta = scoreDelta(report)
    const gain = report.projectedScore - report.score
    const fixes = topFixCount(report.issues)
    const hasFigures = gain > 0 || Boolean(delta)

    const sinceNote = delta
        ? delta.change === 0
            ? "same as then"
            : `${delta.change > 0 ? "+" : "−"}${Math.abs(delta.change)} since`
        : ""

    return (
        <section
            aria-labelledby="score-heading"
            className='relative overflow-hidden bg-[var(--color-ink)] p-[var(--space-6)] text-[var(--ink-text)] md:p-[var(--space-8)]'
        >
            <span
                aria-hidden="true"
                className='tnum pointer-events-none absolute right-[var(--space-8)] top-[-30px] hidden font-display text-[230px] font-normal leading-none text-[var(--color-accent)] opacity-[0.09] md:block'
            >
                {report.score}
            </span>

            <div className='relative grid max-w-[1000px] items-start gap-[var(--space-6)] md:grid-cols-[auto_minmax(0,1fr)] md:gap-[var(--space-8)]'>
                <div className='md:border-r md:border-[rgba(243,242,242,0.18)] md:pr-[var(--space-8)]'>
                    <p className='m-0 mb-[var(--space-1)] text-[10px] uppercase tracking-[0.12em] text-[var(--color-accent-300)]'>Score</p>
                    <p className='tnum m-0 font-display text-[72px] font-normal leading-[0.9] md:text-[96px]'>
                        {report.score}
                        <span className='text-[26px] text-[var(--ink-text-50)]'>/100</span>
                    </p>
                    <h2 id="score-heading" className='m-0 mt-[var(--space-3)] font-display text-[22px] font-semibold text-[var(--color-accent-200)]'>
                        {report.band}
                    </h2>
                    <p className='m-0 mt-[2px] text-[12px] text-[var(--ink-text-55)]'>{bandNote(report.band)}</p>
                </div>

                <div>
                    {report.verdict && (
                        <p className='m-0 mb-[var(--space-4)] max-w-[60ch] text-[16px] leading-[1.75] text-[var(--ink-text-90)]'>{report.verdict}</p>
                    )}

                    {hasFigures && (
                        <div className='flex flex-wrap gap-[var(--space-6)] border-t border-[rgba(243,242,242,0.18)] pt-[var(--space-4)]'>
                            {gain > 0 && (
                                <Figure
                                    label={`If you fix the top ${WORDS[fixes] ?? fixes}`}
                                    value={report.projectedScore}
                                    note={`+${gain} marks`}
                                />
                            )}
                            {gain > 0 && delta && <span className='w-px bg-[rgba(243,242,242,0.18)]' aria-hidden="true" />}
                            {delta && (
                                <Figure
                                    label={`Previous upload${formatDay(delta.analysedAt) ? ` · ${formatDay(delta.analysedAt)}` : ""}`}
                                    value={delta.previousScore}
                                    note={sinceNote}
                                />
                            )}
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}

export default ScoreHero
