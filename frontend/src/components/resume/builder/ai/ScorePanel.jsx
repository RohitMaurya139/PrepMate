import { useId } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiCheck, FiZap } from 'react-icons/fi'
import { costLabel } from '../../../../hooks/usePricing'
import { refLabel } from '../sectionMeta.js'
import { BUTTON, PRIMARY_BUTTON } from '../styles.js'

const SEVERITY = {
    high: { text: 'Fix first', style: 'border-red-200 bg-red-50 text-red-800' },
    medium: { text: 'Worth fixing', style: 'border-amber-200 bg-amber-50 text-amber-900' },
    low: { text: 'Polish', style: 'border-black/10 bg-black/[0.04] text-black/65' },
}

const bandOf = (score) => (score >= 80 ? 'Strong' : score >= 60 ? 'Good start' : 'Needs work')

const RADIUS = 40
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

function ScoreRing({ score }) {
    const colour = score >= 80 ? '#047857' : score >= 60 ? '#b45309' : '#b91c1c'

    return (
        <div className='relative h-28 w-28 shrink-0'>
            <svg viewBox='0 0 100 100' className='h-full w-full -rotate-90' aria-hidden='true'>
                <circle cx='50' cy='50' r={RADIUS} fill='none' stroke='#e5e7eb' strokeWidth='10' />
                <circle cx='50' cy='50' r={RADIUS} fill='none' stroke={colour} strokeWidth='10' strokeLinecap='round'
                    strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - score / 100)} />
            </svg>
            <div className='absolute inset-0 flex flex-col items-center justify-center'>
                <span className='text-2xl font-bold tabular-nums'>{score}</span>
                <span className='text-[11px] text-black/50'>out of 100</span>
            </div>
        </div>
    )
}

/**
 * The paid review: a score out of 100 (automatic checks 40%, the AI's rubric
 * 60%), marks by category, and issues with "Go to" for the part to fix.
 * The result stays in the builder until the next review.
 */
function ScorePanel({ resume, review, cost, onGoTo }) {
    const headingId = useId()
    const { busy, data, error } = review
    const urgent = data ? data.issues.filter((issue) => issue.severity === 'high').length : 0

    return (
        <div className='flex flex-col gap-5'>
            {!data && (
                <div className='flex flex-col gap-2'>
                    <p className='text-sm leading-6 text-black/70'>
                        Get a score out of 100 and a list of what to fix first. The review looks at impact, clarity,
                        relevance to your target role, skills and structure.
                    </p>
                    <p className='text-xs leading-5 text-black/50'>
                        Target role: {resume.targetRole.trim() || 'not set. Add one in Contact details for a sharper review.'}
                    </p>
                </div>
            )}

            {error && (
                <p role='alert' className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700'>
                    {error.message}
                    {error.needsCoins && <> <Link to='/billing' className='font-semibold underline'>Buy coins</Link></>}
                </p>
            )}

            {data && (
                <>
                    <div className='flex flex-col items-center gap-4 sm:flex-row'>
                        <ScoreRing score={data.score} />
                        <div className='text-center sm:text-left'>
                            <p className='text-lg font-bold'>{bandOf(data.score)}</p>
                            <p className='text-sm leading-6 text-black/60'>
                                {data.issues.length === 0
                                    ? 'No issues found.'
                                    : `${urgent} to fix first, ${data.issues.length - urgent} more ${data.issues.length - urgent === 1 ? 'suggestion' : 'suggestions'}.`}
                            </p>
                            <p className='mt-1 text-xs leading-5 text-black/45'>
                                Reviews your resume as it was when you asked. Automatic checks count for 40%, the AI review for 60%.
                            </p>
                        </div>
                    </div>

                    <section aria-labelledby={`${headingId}-marks`}>
                        <h3 id={`${headingId}-marks`} className='text-sm font-semibold'>Marks by category</h3>
                        <ul className='mt-2 flex flex-col gap-3'>
                            {data.breakdown.map((category) => (
                                <li key={category.key}>
                                    <div className='flex items-baseline justify-between gap-3 text-sm'>
                                        <span className='font-medium'>{category.label}</span>
                                        <span className='tabular-nums text-black/60'>{category.score}/10</span>
                                    </div>
                                    <div className='mt-1 h-1.5 overflow-hidden rounded-full bg-black/10'>
                                        <div className='h-full rounded-full bg-violet-600' style={{ width: `${category.score * 10}%` }} />
                                    </div>
                                    {category.comment && <p className='mt-1 text-xs leading-5 text-black/55'>{category.comment}</p>}
                                </li>
                            ))}
                        </ul>
                    </section>

                    {data.issues.length > 0 && (
                        <section aria-labelledby={`${headingId}-issues`}>
                            <h3 id={`${headingId}-issues`} className='text-sm font-semibold'>What to fix</h3>
                            <ul className='mt-2 flex flex-col gap-2'>
                                {data.issues.map((issue, index) => {
                                    const where = refLabel(resume, issue.ref)

                                    return (
                                        <li key={`${index}:${issue.message}`}
                                            className='flex flex-col gap-2 rounded-lg border border-black/8 p-3 sm:flex-row sm:items-start sm:justify-between'>
                                            <div className='min-w-0'>
                                                <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${SEVERITY[issue.severity].style}`}>
                                                    {SEVERITY[issue.severity].text}
                                                </span>
                                                <p className='mt-1.5 text-sm leading-6'>{issue.message}</p>
                                                {where && <p className='text-xs text-black/50'>{where}</p>}
                                            </div>
                                            {where && (
                                                <button type='button' onClick={() => onGoTo(issue.ref)} className={`${BUTTON} shrink-0`}>
                                                    Go to<span className='sr-only'> {where}</span> <FiArrowRight aria-hidden='true' />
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
                            <h3 id={`${headingId}-strengths`} className='text-sm font-semibold'>Strengths</h3>
                            <ul className='mt-2 flex flex-col gap-1.5'>
                                {data.strengths.map((strength) => (
                                    <li key={strength} className='flex items-start gap-2 text-sm leading-6'>
                                        <FiCheck aria-hidden='true' className='mt-1 shrink-0 text-emerald-600' /> {strength}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}

            <div className='flex flex-wrap gap-2 border-t border-black/8 pt-4'>
                <button type='button' onClick={() => review.run(resume)} disabled={busy} className={PRIMARY_BUTTON}>
                    <FiZap aria-hidden='true' />
                    {busy ? 'Reviewing…' : `${data ? 'Review again' : 'Review my resume'}${costLabel(cost)}`}
                </button>
            </div>

            <p role='status' className='sr-only'>{busy ? 'Reviewing your resume' : data ? `Score ${data.score} out of 100` : ''}</p>
        </div>
    )
}

export default ScorePanel
