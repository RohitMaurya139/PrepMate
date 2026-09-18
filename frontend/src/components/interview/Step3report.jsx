import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, Download } from 'lucide-react'
import { useReactToPrint } from 'react-to-print'

import SectionHeading from '../SectionHeading'
import { formatLongDay } from '../scorer/reportView'
import { hiddenScoresLine } from './reportStanding'

/** The first answers shown in full; the rest sit behind "Show the remaining…". */
const VISIBLE_ANSWERS = 3

/** The four measures the design sets on each answer's row, from the eight the reviewer scores. */
const MEASURES = [
    ["Clarity", "clarity"],
    ["Relevance", "relevance"],
    ["Communication", "communication"],
    ["Detail", "detail"],
]

const WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]

const INK_CHIP = 'rounded-[2px] border border-[var(--ink-rule-strong)] px-[7px] py-[2px] text-[var(--ink-text-72)]'
const INK_ACTION =
    'inline-flex min-h-[36px] cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-[4px] border px-[var(--space-3)] font-display text-[13px] font-semibold no-underline'

function ListColumn({ title, items, empty, marker }) {
    return (
        <div>
            <h2 className='m-0 mb-[var(--space-3)] text-[20px] font-semibold'>{title}</h2>
            {items?.length ? (
                <ul className='m-0 flex list-none flex-col gap-[11px] p-0 text-[14px] leading-[1.7]'>
                    {items.map((item, index) => (
                        <li key={`${index}-${item}`} className='grid grid-cols-[22px_minmax(0,1fr)] gap-[11px]'>
                            {marker(index)}
                            <span>{item}</span>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className='m-0 text-[14px] text-[var(--text-55)]'>{empty}</p>
            )}
        </div>
    )
}

function Answer({ item, index, collapsed = false }) {
    const feedback = item.feedback ?? {}

    return (
        <article className={`${collapsed ? 'hidden print:grid' : 'grid'} grid-cols-[52px_minmax(0,1fr)] gap-[var(--space-5)] border-b border-[var(--color-divider)] py-[var(--space-6)] first:pt-0`}>
            <div>
                <p className='tnum m-0 font-display text-[26px] leading-none text-[var(--color-accent)]'>{String(index + 1).padStart(2, "0")}</p>
                <p className='tnum m-0 mt-[6px] font-display text-[20px] leading-none'>{feedback.score ?? 0}</p>
                <p className='m-0 text-[10px] uppercase tracking-[0.08em] text-[var(--text-50)]'>score</p>
            </div>

            <div className='min-w-0'>
                <h3 className='m-0 mb-[var(--space-3)] text-[21px] font-semibold leading-[1.3]' style={{ textWrap: "pretty" }}>
                    {item.question}
                </h3>

                <div className='mb-[var(--space-4)] grid gap-[var(--space-6)] [grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr))]'>
                    <div>
                        <p className='m-0 mb-[6px] text-[10px] uppercase tracking-[0.1em] text-[var(--text-55)]'>Your answer</p>
                        <p className='m-0 whitespace-pre-line text-[14px] leading-[1.75]' style={{ textAlign: "justify", hyphens: "auto" }}>
                            {item.userAnswer ? `“${item.userAnswer}”` : <span className='text-[var(--text-55)]'>No answer was submitted.</span>}
                        </p>
                    </div>
                    <div className='sm:border-l sm:border-[var(--color-divider)] sm:pl-[var(--space-5)]'>
                        <p className='m-0 mb-[6px] text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>Model answer</p>
                        <p className='m-0 whitespace-pre-line text-[14px] leading-[1.75]' style={{ textAlign: "justify", hyphens: "auto" }}>
                            {feedback.idealAnswer || <span className='text-[var(--text-55)]'>No model answer was written for this question.</span>}
                        </p>
                    </div>
                </div>

                <div className='mb-[var(--space-3)] flex flex-wrap gap-x-[var(--space-6)] gap-y-[var(--space-1)] border-y border-[var(--color-divider)] py-[11px]'>
                    {MEASURES.map(([label, key]) => (
                        <span key={key} className='text-[12px]'>
                            <span className='text-[var(--text-55)]'>{label}</span>{" "}
                            <span className='tnum font-display text-[16px]'>{feedback[key] ?? 0}</span>
                        </span>
                    ))}
                </div>

                <p className='m-0 border-l-2 border-[var(--color-accent-400)] pl-[var(--space-3)] text-[14px] leading-[1.75] text-[color-mix(in_srgb,var(--color-text)_80%,transparent)]'>
                    {feedback.feedback || "No feedback was written for this answer."}
                </p>

                {feedback.improvements?.length > 0 && (
                    <ul className='m-0 mt-[var(--space-3)] flex list-none flex-col gap-[6px] p-0 pl-[var(--space-3)] text-[13px] leading-[1.6] text-[var(--text-70)]'>
                        {feedback.improvements.map((tip, tipIndex) => (
                            <li key={tipIndex} className='grid grid-cols-[14px_minmax(0,1fr)] gap-[6px]'>
                                <span className='font-display text-[var(--color-accent)]' aria-hidden="true">·</span>
                                <span>{tip}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </article>
    )
}

/**
 * The interview report: an ink band with the overall score, the role, the
 * summary and what to do next; then paper, with the three lists and every
 * answer set beside its model answer. The green, red and sky panels and the
 * four black stat cards are gone.
 */
function Step3report({ report, standing = "" }) {
    const reportRef = useRef(null)
    const [showAll, setShowAll] = useState(false)

    /*
     * "Save as PDF" prints this report through the browser. It used to reuse the
     * resume builder's DownloadBtn, which posts the markup to the resume PDF
     * service — and that service refuses anything that is not a resume sheet
     * (document.js requires "rt-sheet"), then falls back to printing with only
     * the resume stylesheet. The report never came out. This keeps the app's
     * styles and prints the ink band as it is on screen.
     */
    const print = useReactToPrint({ contentRef: reportRef, documentTitle: `FresherAI interview report - ${report.role}` })

    const questions = report.questions ?? []
    const hidden = questions.length - VISIBLE_ANSWERS
    const finishedOn = formatLongDay(report.updatedAt ?? report.createdAt)
    const count = questions.length

    const chips = [
        report.type === "hr" ? "HR" : "Technical",
        report.difficulty ? report.difficulty.charAt(0).toUpperCase() + report.difficulty.slice(1) : "",
        `${count} questions`,
        report.company,
    ].filter(Boolean)

    return (
        <div ref={reportRef} className='bg-[var(--color-paper)]'>
            <section className='relative overflow-hidden bg-[var(--color-ink)] p-[var(--space-6)] text-[var(--ink-text)] [-webkit-print-color-adjust:exact] [print-color-adjust:exact] md:p-[var(--space-8)]'>
                <span
                    aria-hidden="true"
                    className='tnum pointer-events-none absolute right-[var(--space-8)] top-[-34px] hidden font-display text-[240px] leading-none text-[var(--color-accent)] opacity-[0.09] md:block'
                >
                    {report.overallScore ?? 0}
                </span>

                <div className='relative max-w-[1040px]'>
                    <div className='mb-[var(--space-5)] flex flex-wrap items-center gap-[var(--space-3)] print:hidden'>
                        <Link to="/dashboard" className='inline-flex items-center gap-[6px] text-[12px] text-[var(--ink-text-60)] no-underline hover:text-[var(--color-accent-200)]'>
                            <ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" /> Dashboard
                        </Link>
                        <span className='h-3 w-px bg-[rgba(243,242,242,0.2)]' aria-hidden="true" />
                        <span className='text-[12px] text-[var(--ink-text-60)]'>Interview report{finishedOn ? ` · ${finishedOn}` : ""}</span>
                    </div>

                    <div className='grid items-start gap-[var(--space-6)] md:grid-cols-[auto_minmax(0,1fr)] md:gap-[var(--space-8)]'>
                        <div className='md:border-r md:border-[rgba(243,242,242,0.18)] md:pr-[var(--space-8)]'>
                            <p className='m-0 mb-[var(--space-1)] text-[10px] uppercase tracking-[0.12em] text-[var(--color-accent-300)]'>Overall</p>
                            <p className='tnum m-0 font-display text-[72px] font-normal leading-[0.9] md:text-[96px]'>
                                {report.overallScore ?? 0}
                                <span className='text-[26px] text-[var(--ink-text-50)]'>/100</span>
                            </p>
                            {standing && <p className='tnum m-0 mt-[var(--space-3)] text-[12px] text-[var(--ink-text-55)]'>{standing}</p>}
                        </div>

                        <div>
                            <h1 className='m-0 mb-[var(--space-2)] font-display text-[28px] font-normal leading-[1.15] tracking-[-0.02em] md:text-[32px]'>
                                {report.role}
                            </h1>
                            <p className='m-0 mb-[var(--space-4)] flex flex-wrap gap-[var(--space-2)] text-[11px] uppercase tracking-[0.06em]'>
                                {chips.map((chip) => <span key={chip} className={INK_CHIP}>{chip}</span>)}
                                {report.useResume && (
                                    <span className='rounded-[2px] border border-[var(--color-accent-700)] px-[7px] py-[2px] text-[var(--color-accent-300)]'>Resume-based</span>
                                )}
                            </p>
                            {report.summary && (
                                <p className='m-0 mb-[var(--space-5)] max-w-[62ch] text-[16px] leading-[1.75] text-[var(--ink-text-90)]'>{report.summary}</p>
                            )}

                            <div className='flex flex-wrap gap-[var(--space-2)] print:hidden'>
                                <Link to="/roadmap" className={`${INK_ACTION} border-[var(--color-accent-500)] bg-[var(--ink-accent-tint-soft)] text-[var(--color-accent-200)] hover:bg-[var(--ink-accent-tint)]`}>
                                    Build a roadmap from this
                                </Link>
                                <Link to="/interview" className={`${INK_ACTION} border-[var(--ink-rule-strong)] text-[var(--ink-text)] hover:bg-[rgba(243,242,242,0.07)]`}>
                                    Run it again
                                </Link>
                                <button type="button" onClick={() => print()} className={`${INK_ACTION} border-[var(--ink-rule-strong)] text-[var(--ink-text)] hover:bg-[rgba(243,242,242,0.07)]`}>
                                    <Download size={14} strokeWidth={1.6} aria-hidden="true" /> Save as PDF
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <div className='max-w-[1160px] px-[var(--space-3)] py-[var(--space-8)] md:px-[var(--space-8)]'>
                <section className='grid gap-[var(--space-8)] border-b border-[var(--color-divider)] pb-[var(--space-8)] [grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))]'>
                    <ListColumn
                        title="What went well"
                        items={report.strengths}
                        empty="No strengths were listed for this interview."
                        marker={() => <Check size={16} strokeWidth={2} className='mt-[4px] text-[var(--color-accent-700)]' aria-hidden="true" />}
                    />
                    <ListColumn
                        title="What to work on"
                        items={report.weaknesses}
                        empty="Nothing was flagged to work on."
                        marker={() => <span className='text-center font-display leading-[1.6] text-[var(--color-accent)]' aria-hidden="true">·</span>}
                    />
                    <ListColumn
                        title="Do this next"
                        items={report.recommendations}
                        empty="No next steps were suggested."
                        marker={(index) => <span className='tnum font-display text-[15px] text-[var(--color-accent)]'>{index + 1}</span>}
                    />
                </section>

                <section className='mt-[var(--space-8)]'>
                    <SectionHeading
                        size="lg"
                        title="Question by question"
                        aside={`${count === 1 ? "One answer" : `${(WORDS[count] ?? count).replace(/^./, (c) => c.toUpperCase())} answers`}, each marked out of 100`}
                        className="!mb-[var(--space-6)]"
                    />

                    {/* Every answer is rendered; the collapsed ones are hidden on screen only, so the PDF is always complete. */}
                    {questions.map((item, index) => (
                        <Answer key={index} item={item} index={index} collapsed={!showAll && index >= VISIBLE_ANSWERS} />
                    ))}

                    {hidden > 0 && (
                        <div className='flex flex-wrap items-center justify-between gap-[var(--space-3)] pt-[var(--space-4)] print:hidden'>
                            <span className='tnum text-[13px] text-[var(--text-60)]'>{showAll ? "" : hiddenScoresLine(questions, VISIBLE_ANSWERS)}</span>
                            <button
                                type="button"
                                onClick={() => setShowAll((was) => !was)}
                                aria-expanded={showAll}
                                className='min-h-[36px] cursor-pointer rounded-[4px] px-[var(--space-1)] font-display text-[13px] font-semibold text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_10%,transparent)]'
                            >
                                {showAll ? "Show fewer" : `Show the remaining ${WORDS[hidden] ?? hidden}`}
                            </button>
                        </div>
                    )}
                </section>
            </div>
        </div>
    )
}

export default Step3report
