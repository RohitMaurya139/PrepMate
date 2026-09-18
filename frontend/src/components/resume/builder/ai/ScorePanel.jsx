import { useId } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check } from 'lucide-react'
import { costLabel } from '../../../../hooks/usePricing'
import { refLabel } from '../sectionMeta.js'
import { ALERT, BUTTON, CHIP, LINK, PRIMARY_BUTTON } from '../styles.js'

/**
 * Severity is a ramp step plus the word, as in the scorer's fix list: the red,
 * amber and grey SEVERITY map is gone.
 */
const SEVERITY_TEXT = { high: 'Fix first', medium: 'Worth fixing', low: 'Polish' }

const SEVERITY_CHIP = {
    high: 'border-[var(--color-accent-500)] text-[var(--color-accent-800)]',
    medium: 'border-[var(--color-divider)] text-[var(--text-70)]',
    low: 'border-[var(--color-divider)] text-[var(--text-55)]',
}

const bandOf = (score) => (score >= 80 ? 'Strong' : score >= 60 ? 'Good start' : 'Needs work')

const SUBHEAD = 'm-0 font-display text-[15px] font-semibold'

/**
 * The paid review, with the score as a figure rather than a coloured ring: a score out of 100 (automatic checks 40%, the AI's rubric
 * 60%), marks by category, and issues with "Go to" for the part to fix.
 * The result stays in the builder until the next review.
 */
function ScorePanel({ resume, review, cost, onGoTo }) {
    const headingId = useId()
    const { busy, data, error } = review
    const urgent = data ? data.issues.filter((issue) => issue.severity === 'high').length : 0

    return (
        <div className='flex flex-col gap-[var(--space-5)]'>
            {!data && (
                <div className='flex flex-col gap-[var(--space-2)]'>
                    <p className='m-0 text-[14px] leading-[1.7] text-[var(--text-70)]'>
                        Get a score out of 100 and a list of what to fix first. The review looks at impact, clarity,
                        relevance to your target role, skills and structure.
                    </p>
                    <p className='m-0 text-[12px] leading-[1.6] text-[var(--text-55)]'>
                        Target role: {resume.targetRole.trim() || 'not set. Add one in Contact details for a sharper review.'}
                    </p>
                </div>
            )}

            {error && (
                <p role='alert' className={ALERT}>
                    {error.message}
                    {error.needsCoins && <> <Link to='/billing' className={LINK}>Buy coins</Link></>}
                </p>
            )}

            {data && (
                <>
                    <div className='flex flex-wrap items-end gap-x-[var(--space-5)] gap-y-[var(--space-2)] border-b border-[var(--color-divider)] pb-[var(--space-4)]'>
                        <p className='tnum m-0 font-display text-[56px] font-normal leading-[0.9]'>
                            {data.score}
                            <span className='text-[20px] text-[var(--text-50)]'>/100</span>
                        </p>
                        <div className='min-w-[14rem] flex-1'>
                            <p className='m-0 font-display text-[19px] font-semibold text-[var(--color-accent-700)]'>{bandOf(data.score)}</p>
                            <p className='m-0 text-[13px] leading-[1.6] text-[var(--text-70)]'>
                                {data.issues.length === 0
                                    ? 'No issues found.'
                                    : `${urgent} to fix first, ${data.issues.length - urgent} more ${data.issues.length - urgent === 1 ? 'suggestion' : 'suggestions'}.`}
                            </p>
                            <p className='m-0 mt-[4px] text-[12px] leading-[1.6] text-[var(--text-55)]'>
                                Reviews your resume as it was when you asked. Automatic checks count for 40%, the AI review for 60%.
                            </p>
                        </div>
                    </div>

                    <section aria-labelledby={`${headingId}-marks`}>
                        <h3 id={`${headingId}-marks`} className={SUBHEAD}>Marks by category</h3>
                        <ul className='m-0 mt-[var(--space-2)] flex list-none flex-col gap-[var(--space-3)] p-0'>
                            {data.breakdown.map((category) => (
                                <li key={category.key}>
                                    <div className='flex items-baseline justify-between gap-[var(--space-3)] text-[14px]'>
                                        <span>{category.label}</span>
                                        <span className='tnum text-[var(--text-60)]'>{category.score}/10</span>
                                    </div>
                                    <div className='mt-[4px] h-[4px] overflow-hidden rounded-[2px] bg-[var(--color-divider)]'>
                                        <div className='h-full origin-left bg-[var(--color-accent)]' style={{ transform: `scaleX(${category.score / 10})` }} />
                                    </div>
                                    {category.comment && <p className='m-0 mt-[4px] text-[12px] leading-[1.6] text-[var(--text-60)]'>{category.comment}</p>}
                                </li>
                            ))}
                        </ul>
                    </section>

                    {data.issues.length > 0 && (
                        <section aria-labelledby={`${headingId}-issues`}>
                            <h3 id={`${headingId}-issues`} className={SUBHEAD}>What to fix</h3>
                            <ul className='m-0 mt-[var(--space-2)] flex list-none flex-col p-0'>
                                {data.issues.map((issue, index) => {
                                    const where = refLabel(resume, issue.ref)

                                    return (
                                        <li key={`${index}:${issue.message}`}
                                            className='flex flex-col gap-[var(--space-2)] border-t border-[var(--color-divider)] py-[var(--space-3)] sm:flex-row sm:items-start sm:justify-between'>
                                            <div className='min-w-0'>
                                                <span className={`${CHIP} inline-flex ${SEVERITY_CHIP[issue.severity] ?? SEVERITY_CHIP.medium}`}>
                                                    {SEVERITY_TEXT[issue.severity] ?? SEVERITY_TEXT.medium}
                                                </span>
                                                <p className='m-0 mt-[6px] text-[14px] leading-[1.7]'>{issue.message}</p>
                                                {where && <p className='m-0 text-[12px] text-[var(--text-55)]'>{where}</p>}
                                            </div>
                                            {where && (
                                                <button type='button' onClick={() => onGoTo(issue.ref)} className={`${BUTTON} shrink-0`}>
                                                    Go to<span className='sr-only'> {where}</span> <ArrowRight size={14} strokeWidth={1.6} aria-hidden='true' />
                                                </button>
                                            )}
                                        </li>
                                    )
                                })}
                            </ul>
                        </section>
                    )}

                    {data.strengths.length > 0 && (
                        <section aria-labelledby={`${headingId}-strengths`}>
                            <h3 id={`${headingId}-strengths`} className={SUBHEAD}>Strengths</h3>
                            <ul className='m-0 mt-[var(--space-2)] flex list-none flex-col gap-[6px] p-0'>
                                {data.strengths.map((strength) => (
                                    <li key={strength} className='flex items-start gap-[var(--space-2)] text-[14px] leading-[1.7]'>
                                        <Check size={14} strokeWidth={1.6} aria-hidden='true' className='mt-[5px] shrink-0 text-[var(--color-accent-700)]' /> {strength}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}

            <div className='flex flex-wrap gap-[var(--space-2)] border-t border-[var(--color-divider)] pt-[var(--space-4)]'>
                <button type='button' onClick={() => review.run(resume)} disabled={busy} className={PRIMARY_BUTTON}>
                    {busy ? 'Reviewing…' : `${data ? 'Review again' : 'Review my resume'}${costLabel(cost)}`}
                </button>
            </div>

            <p role='status' className='sr-only'>{busy ? 'Reviewing your resume' : data ? `Score ${data.score} out of 100` : ''}</p>
        </div>
    )
}

export default ScorePanel
