import { useState } from 'react'
import { Link } from 'react-router-dom'
import { assistResumeSection } from '../../apis/career.api'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import { button } from '../controls'
import CopyText from './CopyText'
import { SEVERITY_LABELS, assistContextFor, assistSectionFor, gainLabel, splitIssues } from './reportView'
import SectionHeading from '../SectionHeading'

/**
 * Severity is a ramp step plus the word, never a hue. High carries the accent
 * border and the deepest text; medium and low share the divider and step down
 * in ink. The red / amber / grey SEVERITY map this replaced is gone.
 */
const SEVERITY_CHIP = {
    high: "border-[var(--color-accent-500)] text-[var(--color-accent-800)]",
    medium: "border-[var(--color-divider)] text-[var(--text-70)]",
    low: "border-[var(--color-divider)] text-[var(--text-55)]",
}

const TERM = "pt-[2px] font-display text-[13px] font-semibold uppercase tracking-[0.04em] text-[var(--text-65)]"

function AiRewrite({ issue, section, profile, targetRole, coins, onBalance }) {
    const [state, setState] = useState({ status: "idle" })

    const rewrite = async () => {
        setState({ status: "loading" })

        try {
            const response = await assistResumeSection({ section, text: issue.evidence, targetRole, context: assistContextFor(profile) })

            if (typeof response?.interviewCoin === "number") onBalance?.(response.interviewCoin)

            setState({ status: "done", improved: response?.data?.improved ?? "", tips: response?.data?.tips ?? [] })
        } catch (error) {
            setState({
                status: "error",
                message: errorMessage(error, "The rewrite didn't work. Please try again."),
                needsCoins: isInsufficientCoins(error),
            })
        }
    }

    return (
        <>
            {state.status !== "done" && (
                <button type="button" onClick={rewrite} disabled={state.status === "loading"} className={button("primary", "xs")}>
                    {state.status === "loading" ? "Rewriting…" : `Rewrite with AI${costLabel(coins)}`}
                </button>
            )}

            {state.status === "error" && (
                <p role="alert" className='m-0 basis-full text-[13px] text-[var(--color-accent-800)]'>
                    {state.message}
                    {state.needsCoins && (
                        <>
                            {" "}
                            <Link to="/billing" className='font-semibold text-[var(--color-accent-700)] underline'>Buy coins</Link>
                        </>
                    )}
                </p>
            )}

            {state.status === "done" && state.improved && (
                <div
                    aria-live="polite"
                    className='basis-full rounded-[4px] border border-[var(--color-accent-400)] bg-[color-mix(in_srgb,var(--color-accent)_6%,transparent)] p-[var(--space-3)]'
                >
                    <p className='m-0 text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>Suggested rewrite</p>
                    <p className='m-0 mt-[var(--space-1)] whitespace-pre-line text-[14px] leading-[1.7]'>{state.improved}</p>
                    {state.tips.length > 0 && (
                        <ul className='m-0 mt-[var(--space-2)] list-disc pl-[var(--space-4)] text-[12px] leading-[1.6] text-[var(--text-70)]'>
                            {state.tips.map((tip) => <li key={tip}>{tip}</li>)}
                        </ul>
                    )}
                    <div className='mt-[var(--space-2)]'>
                        <CopyText text={state.improved} description="suggested rewrite" />
                    </div>
                </div>
            )}
        </>
    )
}

function FixItem({ issue, rank, categoryLabel, profile, targetRole, coins, onBalance }) {
    const section = assistSectionFor(issue, profile)

    return (
        <li className='grid grid-cols-[34px_minmax(0,1fr)] gap-[var(--space-4)] border-t border-[var(--color-divider)] pt-[var(--space-6)] first:border-t-0 first:pt-0'>
            <span className='tnum pt-[2px] font-display text-[24px] leading-none text-[var(--color-accent)]' aria-hidden="true">
                {String(rank).padStart(2, "0")}
            </span>

            <div className='min-w-0'>
                <div className='mb-[6px] flex flex-wrap items-center gap-[var(--space-2)]'>
                    <span
                        className={`whitespace-nowrap rounded-[2px] border px-[6px] py-[2px] text-[10px] uppercase tracking-[0.1em] ${
                            SEVERITY_CHIP[issue.severity] ?? SEVERITY_CHIP.medium
                        }`}
                    >
                        {SEVERITY_LABELS[issue.severity] ?? "Medium"}
                    </span>
                    {gainLabel(issue.gain) && <span className='text-[12px] text-[var(--color-accent-700)]'>{gainLabel(issue.gain)}</span>}
                    {categoryLabel && <span className='text-[12px] text-[var(--text-55)]'>{categoryLabel}</span>}
                </div>

                <h3 className='m-0 mb-[var(--space-2)] font-display text-[19px] font-semibold leading-[1.3]'>{issue.title}</h3>

                {issue.evidence && (
                    <blockquote className='m-0 mb-[var(--space-3)] border-l-2 border-[var(--color-accent-400)] bg-[var(--surface-60)] px-[15px] py-[11px] text-[14px] leading-[1.65] [overflow-wrap:anywhere]'>
                        “
                        <span className='underline decoration-[var(--color-accent-600)] decoration-wavy underline-offset-4'>
                            {issue.evidence}
                        </span>
                        ”
                    </blockquote>
                )}

                <dl className='m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-[var(--space-4)] gap-y-[6px] text-[14px] leading-[1.7]'>
                    {issue.why && (
                        <>
                            <dt className={TERM}>Why</dt>
                            <dd className='m-0'>{issue.why}</dd>
                        </>
                    )}
                    <dt className={TERM}>How</dt>
                    <dd className='m-0'>{issue.fix}</dd>
                </dl>

                <div className='mt-[var(--space-3)] flex flex-wrap items-start gap-[var(--space-2)]'>
                    {section && (
                        <AiRewrite issue={issue} section={section} profile={profile} targetRole={targetRole} coins={coins} onBalance={onBalance} />
                    )}
                    {/* "Go to this bullet" in the design, but the builder has no deep link to a bullet, so this says what it does. */}
                    <Link to="/resume" className={button("secondary", "xs")}>Fix in builder</Link>
                </div>
            </div>
        </li>
    )
}

/** Issues ranked fix-first by the service: severity, then the marks fixing them earns. */
function FixList({ report, onBalance }) {
    const pricing = usePricing()
    const { top, more } = splitIssues(report.issues)

    if (!top.length) return null

    const categoryLabels = Object.fromEntries((report.categories ?? []).map((category) => [category.id, category.label]))
    const available = report.projectedScore - report.score

    return (
        <section aria-labelledby="fixes-heading">
            <SectionHeading
                id="fixes-heading"
                size="lg"
                title="Fix these first"
                className="!mb-[var(--space-1)]"
                aside={available > 0 && <span className='text-[var(--color-accent-700)]'>+{available} marks available</span>}
            />
            <p className='m-0 mb-[var(--space-5)] text-[13px] text-[var(--text-60)]'>
                Ranked by severity, then by the marks fixing each one earns.
            </p>

            <ol className='m-0 flex list-none flex-col gap-[var(--space-6)] p-0'>
                {top.map((issue, index) => (
                    <FixItem
                        key={issue.id}
                        issue={issue}
                        rank={index + 1}
                        categoryLabel={categoryLabels[issue.category]}
                        profile={report.profile}
                        targetRole={report.targetRole}
                        coins={pricing["resume-assist"]?.coins}
                        onBalance={onBalance}
                    />
                ))}
            </ol>

            {more.length > 0 && (
                <div className='mt-[var(--space-8)] border-t border-dashed border-[var(--color-divider)] pt-[var(--space-4)]'>
                    <h3 className='m-0 mb-[11px] font-sans text-[12px] font-normal uppercase tracking-[0.08em] text-[var(--text-60)]'>Also noted</h3>
                    <ul className='m-0 flex list-none flex-col gap-[var(--space-2)] p-0 text-[14px] leading-[1.7]'>
                        {more.map((issue) => (
                            <li key={issue.id} className='flex items-start justify-between gap-[var(--space-3)]'>
                                <span>
                                    <strong className='font-semibold'>{issue.title}.</strong> {issue.fix}
                                </span>
                                {gainLabel(issue.gain) && (
                                    <span className='shrink-0 text-[12px] text-[var(--color-accent-700)]'>{gainLabel(issue.gain)}</span>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    )
}

export default FixList
