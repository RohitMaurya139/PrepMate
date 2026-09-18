import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import SectionHeading from '../SectionHeading'
import { numberWord, shortDate } from './dashboardSummary'

const VISIBLE_ROWS = 6

const capitalise = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : "")

/**
 * Past interviews, newest first, as one ruled list.
 *
 * Status is a word in a ramp step, never a hue: "Completed" in accent-700,
 * "Unfinished · 4 of 6" in half-strength ink. The emerald and amber it used to
 * carry are gone. The section carries the id the sidebar's "Reports" link
 * scrolls to, because this list is the index of every report.
 */
function InterviewHistory({ interviews = [] }) {
    const navigate = useNavigate()
    const [showAll, setShowAll] = useState(false)

    const rows = showAll ? interviews : interviews.slice(0, VISIBLE_ROWS)
    const hidden = interviews.length > VISIBLE_ROWS

    return (
        <section id="interview-history" aria-labelledby="interview-history-heading" className='mt-[var(--space-8)] scroll-mt-[var(--space-6)]'>
            <SectionHeading
                id="interview-history-heading"
                title="Interview history"
                aside={
                    hidden && (
                        <button
                            type="button"
                            onClick={() => setShowAll((was) => !was)}
                            aria-expanded={showAll}
                            className='cursor-pointer text-[12px] text-[var(--color-accent-700)] hover:underline'
                        >
                            {showAll ? "Show fewer" : `See all ${numberWord(interviews.length)}`}
                        </button>
                    )
                }
            />

            <ul className='m-0 list-none overflow-hidden rounded-[4px] border border-[var(--color-divider)] p-0'>
                {rows.map((interview) => {
                    const completed = interview.status === "completed"
                    const total = interview.questions?.length ?? interview.questionCount ?? 0
                    const date = shortDate(interview.createdAt)
                    const type = interview.type === "hr" ? "HR" : "Technical"
                    const difficulty = capitalise(interview.difficulty || "mixed")
                    const status = completed ? "Completed" : `Unfinished · ${interview.currentQuestion ?? 0} of ${total}`
                    const action = completed ? "View report" : "Resume"

                    return (
                        <li
                            key={interview._id}
                            className='grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-[var(--space-4)] border-t border-[var(--color-divider)] px-[var(--space-4)] py-[var(--space-3)] first:border-t-0 hover:bg-[var(--surface-55)] sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]'
                        >
                            <div className='min-w-0'>
                                <p className='m-0 mb-[3px] font-display text-[17px] font-semibold sm:truncate'>
                                    {interview.role}
                                    {interview.company ? ` · ${interview.company}` : ""}
                                </p>
                                <p className='m-0 text-[12px] text-[var(--text-55)]'>
                                    {type} · {difficulty} · <span className='tnum'>{total}</span> questions ·{" "}
                                    <time dateTime={interview.createdAt}>{date}</time>
                                    {/* On a phone the status joins the meta line instead of taking a column. */}
                                    <span className='sm:hidden'> · {status}</span>
                                </p>
                            </div>

                            <span
                                className={`hidden whitespace-nowrap text-[11px] uppercase tracking-[0.08em] sm:inline ${
                                    completed ? "text-[var(--color-accent-700)]" : "text-[var(--text-50)]"
                                }`}
                            >
                                {status}
                            </span>

                            <span className='tnum min-w-[56px] text-right font-display text-[22px]'>
                                {completed && (
                                    <>
                                        {interview.overallScore ?? 0}
                                        <span className='text-[12px] text-[var(--text-50)]'>/100</span>
                                    </>
                                )}
                            </span>

                            <button
                                type="button"
                                onClick={() =>
                                    navigate(completed ? `/interview/${interview._id}/report` : `/interview/${interview._id}`)
                                }
                                aria-label={`${action}: ${interview.role}, ${date}`}
                                className={`min-h-[36px] cursor-pointer whitespace-nowrap rounded-[4px] border px-[var(--space-3)] font-display text-[12px] ${
                                    completed
                                        ? "border-[var(--color-divider)] hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)]"
                                        : "border-[var(--color-accent)] text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_12%,transparent)]"
                                }`}
                            >
                                {action}
                            </button>
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

export default InterviewHistory
