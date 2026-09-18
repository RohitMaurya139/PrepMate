import { Link } from 'react-router-dom'
import { button } from '../controls'
import CopyText from '../scorer/CopyText'

/**
 * The match report: an ink band with the score and the verdict, then what is
 * already there and what is missing, why you fit and the gaps to close, bullets
 * in the job's language, and what to do before applying.
 *
 * It replaces a colour ring (ScoreRing) and green and red tags (Tag): present
 * skills are accent tags, missing ones are outlined — no hue carries meaning.
 */
const verdictLabel = (score) => (score >= 75 ? "Strong match" : score >= 50 ? "Partial match" : "Weak match")

const TAG = 'inline-flex items-center rounded-[3px] px-[10px] py-[3px] text-[11px] tracking-[0.02em]'

function TagPanel({ title, count, children, note }) {
    return (
        <section className='rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]'>
            <h3 className='m-0 mb-[var(--space-3)] flex items-baseline justify-between font-display text-[17px] font-semibold'>
                {title}
                <span className='tnum text-[12px] font-normal text-[var(--text-55)]'>{count}</span>
            </h3>
            {children}
            {note && <p className='m-0 mt-[var(--space-3)] text-[12px] leading-[1.6] text-[var(--text-60)]'>{note}</p>}
        </section>
    )
}

const TextList = ({ items, empty }) =>
    items?.length ? (
        <ul className='m-0 flex list-none flex-col gap-[var(--space-2)] p-0 text-[14px] leading-[1.7]'>
            {items.map((item, index) => (
                <li key={`${index}-${item}`} className='grid grid-cols-[14px_minmax(0,1fr)] gap-[var(--space-2)]'>
                    <span className='font-display text-[var(--color-accent)]' aria-hidden="true">·</span>
                    <span>{item}</span>
                </li>
            ))}
        </ul>
    ) : (
        <p className='m-0 text-[14px] text-[var(--text-55)]'>{empty}</p>
    )

function MatchResult({ match }) {
    const matched = match.matchedSkills ?? []
    const missing = match.missingKeywords ?? []

    return (
        <div className='flex flex-col gap-[var(--space-5)]'>
            <section className='relative overflow-hidden rounded-[4px] bg-[var(--color-ink)] p-[var(--space-6)] text-[var(--ink-text)]'>
                <span
                    aria-hidden="true"
                    className='tnum pointer-events-none absolute right-[var(--space-5)] top-[-26px] font-display text-[180px] leading-none text-[var(--color-accent)] opacity-10'
                >
                    {match.matchScore}
                </span>

                <div className='relative grid items-center gap-[var(--space-6)] sm:grid-cols-[auto_minmax(0,1fr)]'>
                    <div className='sm:border-r sm:border-[rgba(243,242,242,0.18)] sm:pr-[var(--space-6)]'>
                        <p className='m-0 mb-[var(--space-1)] text-[10px] uppercase tracking-[0.12em] text-[var(--color-accent-300)]'>Match</p>
                        <p className='tnum m-0 font-display text-[72px] leading-[0.9]'>
                            {match.matchScore}
                            <span className='text-[20px] text-[var(--ink-text-50)]'>/100</span>
                        </p>
                    </div>
                    <div>
                        {(match.jobTitle || match.company) && (
                            <p className='m-0 mb-[var(--space-1)] text-[12px] text-[var(--ink-text-55)]'>{[match.jobTitle, match.company].filter(Boolean).join(" · ")}</p>
                        )}
                        <p className='m-0 mb-[6px] font-display text-[24px] font-semibold text-[var(--color-accent-200)]'>{verdictLabel(match.matchScore)}</p>
                        {match.verdict && <p className='m-0 text-[15px] leading-[1.7] text-[var(--ink-text-85)]'>{match.verdict}</p>}
                        {match.resumeLabel && (
                            <p className='m-0 mt-[var(--space-2)] text-[12px] text-[var(--ink-text-50)]'>Matched against {match.resumeLabel}</p>
                        )}
                    </div>
                </div>
            </section>

            <div className='grid gap-[var(--space-4)] [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]'>
                <TagPanel title="Already there" count={matched.length}>
                    {matched.length ? (
                        <div className='flex flex-wrap gap-[6px]'>
                            {matched.map((skill, index) => (
                                <span key={`${index}-${skill}`} className={`${TAG} bg-[var(--color-accent-100)] text-[var(--color-accent-800)]`}>{skill}</span>
                            ))}
                        </div>
                    ) : (
                        <p className='m-0 text-[14px] text-[var(--text-55)]'>None of the job's keywords were found.</p>
                    )}
                </TagPanel>

                <TagPanel
                    title="Missing"
                    count={missing.length}
                    note={missing.length ? "Add one only when you can point at where you used it. A bluffed keyword is the first thing an interviewer probes." : null}
                >
                    {missing.length ? (
                        <div className='flex flex-wrap gap-[6px]'>
                            {missing.map((keyword, index) => (
                                <span key={`${index}-${keyword}`} className={`${TAG} border border-[var(--color-accent)] text-[var(--color-accent-700)]`}>{keyword}</span>
                            ))}
                        </div>
                    ) : (
                        <p className='m-0 text-[14px] text-[var(--text-55)]'>Nothing important is missing.</p>
                    )}
                </TagPanel>
            </div>

            <div className='grid gap-[var(--space-6)] sm:grid-cols-2'>
                <div>
                    <h3 className='m-0 mb-[var(--space-3)] font-display text-[19px] font-semibold'>Why you fit</h3>
                    <TextList items={match.strengths} empty="No strengths were noted." />
                </div>
                <div className='sm:border-l sm:border-[var(--color-divider)] sm:pl-[var(--space-6)]'>
                    <h3 className='m-0 mb-[var(--space-3)] font-display text-[19px] font-semibold'>Gaps to close</h3>
                    <TextList items={match.gaps} empty="No gaps were noted." />
                </div>
            </div>

            <section className='rounded-[4px] border border-[var(--color-divider)]'>
                <div className='flex items-baseline justify-between gap-[var(--space-3)] border-b border-[var(--color-divider)] px-[var(--space-4)] py-[var(--space-3)]'>
                    <h3 className='m-0 font-display text-[17px] font-semibold'>Bullets in the job's language</h3>
                    <span className='text-[12px] text-[var(--text-55)]'>Copy what is true</span>
                </div>
                {match.tailoredBullets?.length ? (
                    <ul className='m-0 list-none p-0'>
                        {match.tailoredBullets.map((bullet, index) => (
                            <li key={`${index}-${bullet}`} className='flex items-start gap-[var(--space-3)] border-t border-[var(--color-divider)] px-[var(--space-4)] py-[var(--space-3)] first:border-t-0'>
                                <p className='m-0 flex-1 text-[14px] leading-[1.7]'>{bullet}</p>
                                <CopyText text={bullet} description="bullet point" />
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className='m-0 px-[var(--space-4)] py-[var(--space-3)] text-[14px] text-[var(--text-55)]'>No bullet points were suggested.</p>
                )}
            </section>

            <section className='border-t border-[var(--color-divider)] pt-[var(--space-5)]'>
                <h3 className='m-0 mb-[var(--space-3)] font-display text-[19px] font-semibold'>Before you apply</h3>
                {match.recommendations?.length ? (
                    <ol className='m-0 flex list-none flex-col gap-[var(--space-2)] p-0 text-[14px] leading-[1.7]'>
                        {match.recommendations.map((item, index) => (
                            <li key={`${index}-${item}`} className='grid grid-cols-[22px_minmax(0,1fr)] gap-[var(--space-2)]'>
                                <span className='tnum font-display text-[15px] text-[var(--color-accent)]'>{index + 1}</span>
                                <span>{item}</span>
                            </li>
                        ))}
                    </ol>
                ) : (
                    <p className='m-0 text-[14px] text-[var(--text-55)]'>No recommendations.</p>
                )}
                <div className='mt-[var(--space-4)] flex flex-wrap gap-[var(--space-2)]'>
                    <Link to="/resume" className={button("primary", "sm")}>Apply these in the builder</Link>
                    <Link to="/interview" className={button("secondary", "sm")}>Interview for this job</Link>
                </div>
            </section>
        </div>
    )
}

export default MatchResult
