import { useState } from 'react'
import { motion } from "motion/react"
import { useNavigate } from 'react-router-dom'
import { FiArrowRight, FiCheckCircle, FiClock, FiPlus } from 'react-icons/fi'

const VISIBLE_ROWS = 6

const formatDate = (value) =>
    new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })

const Chip = ({ children, className = "" }) => (
    <span className={`rounded bg-white/10 px-1.5 py-0.5 ${className}`}>{children}</span>
)

/**
 * Past interviews, newest first. The list endpoint always returned them, but
 * the dashboard never showed them -- a finished report or a half-done
 * interview was unreachable once you navigated away.
 */
function InterviewHistory({ interviews = [], onCreate }) {
    const navigate = useNavigate()
    const [showAll, setShowAll] = useState(false)

    if (!interviews.length) {
        return (
            <div className='rounded-xl border border-dashed border-black/15 bg-[#F8F9FA] px-4 py-8 text-center'>
                <p className='text-sm font-semibold text-[#0A0A0A]'>No interviews yet</p>
                <p className='mt-1 text-xs text-black/45'>Your interviews and their reports will be listed here.</p>
                <button
                    type="button"
                    onClick={onCreate}
                    className='mt-4 inline-flex items-center gap-1.5 rounded-lg bg-black px-3 py-2 text-xs font-semibold text-white hover:bg-[#1a1a1a]'>
                    <FiPlus aria-hidden="true" /> Create Interview
                </button>
            </div>
        )
    }

    const rows = showAll ? interviews : interviews.slice(0, VISIBLE_ROWS)

    return (
        <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className='overflow-hidden rounded-xl border border-white/10 bg-[#000000]/90 shadow-[0_8px_32px_rgba(0,0,0,0.18)]'>
            <ul className='divide-y divide-white/[0.08]'>
                {rows.map((interview) => {
                    const completed = interview.status === "completed"
                    const total = interview.questions?.length ?? interview.questionCount ?? 0
                    const action = completed ? "View report" : "Continue"
                    const date = formatDate(interview.createdAt)

                    return (
                        <li key={interview._id} className='flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center'>
                            <div className='min-w-0 flex-1'>
                                <p className='truncate text-sm font-semibold text-white'>{interview.role}</p>

                                <div className='mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-white/55'>
                                    <Chip className='uppercase tracking-wider'>{interview.type === "hr" ? "HR" : "Technical"}</Chip>
                                    {interview.company && <Chip>{interview.company}</Chip>}
                                    {interview.difficulty && interview.difficulty !== "mixed" && (
                                        <Chip className='capitalize'>{interview.difficulty}</Chip>
                                    )}
                                    <span>{total} questions</span>
                                    <span aria-hidden="true">·</span>
                                    <time dateTime={interview.createdAt}>{date}</time>
                                </div>
                            </div>

                            <div className='flex items-center justify-between gap-3 sm:justify-end'>
                                {completed ? (
                                    <span className='flex items-center gap-1 text-xs text-emerald-300'>
                                        <FiCheckCircle aria-hidden="true" /> Completed
                                    </span>
                                ) : (
                                    <span className='flex items-center gap-1 text-xs text-amber-300'>
                                        <FiClock aria-hidden="true" /> In progress · {interview.currentQuestion}/{total}
                                    </span>
                                )}

                                {completed && (
                                    <span className='w-14 text-right text-sm font-bold text-white'>
                                        {interview.overallScore ?? 0}
                                        <span className='text-[10px] font-normal text-white/40'>/100</span>
                                    </span>
                                )}

                                <button
                                    type="button"
                                    onClick={() => navigate(completed ? `/interview/${interview._id}/report` : `/interview/${interview._id}`)}
                                    aria-label={`${action}: ${interview.role}, ${date}`}
                                    className='inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:border-white/30 hover:bg-white/10'>
                                    {action} <FiArrowRight aria-hidden="true" />
                                </button>
                            </div>
                        </li>
                    )
                })}
            </ul>

            {interviews.length > VISIBLE_ROWS && (
                <button
                    type="button"
                    onClick={() => setShowAll(!showAll)}
                    aria-expanded={showAll}
                    className='w-full border-t border-white/[0.08] py-2 text-xs text-white/60 transition-colors hover:text-white'>
                    {showAll ? "Show fewer" : `Show all ${interviews.length} interviews`}
                </button>
            )}
        </motion.div>
    )
}

export default InterviewHistory
