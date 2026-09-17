import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FiAlertOctagon, FiAlertTriangle, FiEdit3, FiInfo, FiZap } from 'react-icons/fi'
import { assistResumeSection } from '../../apis/career.api'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import CopyText from './CopyText'
import { SEVERITY_LABELS, assistContextFor, assistSectionFor, gainLabel, splitIssues } from './reportView'
import { PANEL, PANEL_HEADER, PANEL_META, PANEL_TITLE } from './ui'

const SEVERITY = {
    high: { Icon: FiAlertOctagon, className: "bg-red-50 text-red-700" },
    medium: { Icon: FiAlertTriangle, className: "bg-amber-50 text-amber-800" },
    low: { Icon: FiInfo, className: "bg-black/5 text-black/70" },
}

const ACTION = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3 text-xs font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-50'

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
                <button type="button" onClick={rewrite} disabled={state.status === "loading"} className={ACTION}>
                    <FiZap aria-hidden="true" />
                    {state.status === "loading" ? "Rewriting…" : `Rewrite with AI${costLabel(coins)}`}
                </button>
            )}

            {state.status === "error" && (
                <p role="alert" className='basis-full text-xs text-red-700'>
                    {state.message}
                    {state.needsCoins && <> <Link to="/billing" className='font-semibold underline'>Buy coins</Link></>}
                </p>
            )}

            {state.status === "done" && state.improved && (
                <div className='basis-full rounded-lg border border-violet-200 bg-violet-50 p-3' aria-live="polite">
                    <p className='text-xs font-semibold uppercase tracking-wide text-violet-800'>Suggested rewrite</p>
                    <p className='mt-1 whitespace-pre-line text-sm leading-6 text-[#0A0A0A]'>{state.improved}</p>
                    {state.tips.length > 0 && (
                        <ul className='mt-2 list-disc space-y-0.5 pl-4 text-xs leading-5 text-black/70'>
                            {state.tips.map((tip) => <li key={tip}>{tip}</li>)}
                        </ul>
                    )}
                    <div className='mt-2'><CopyText text={state.improved} description="suggested rewrite" /></div>
                </div>
            )}
        </>
    )
}

function FixItem({ issue, categoryLabel, profile, targetRole, coins, onBalance }) {
    const { Icon, className } = SEVERITY[issue.severity] ?? SEVERITY.medium
    const section = assistSectionFor(issue, profile)

    return (
        <li className='border-t border-black/10 py-4 first:border-t-0 first:pt-2'>
            <div className='flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs'>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${className}`}>
                    <Icon aria-hidden="true" /> {SEVERITY_LABELS[issue.severity] ?? "Medium"}
                </span>
                {gainLabel(issue.gain) && <span className='font-semibold text-violet-700'>{gainLabel(issue.gain)}</span>}
                {categoryLabel && <span className='text-black/60'>{categoryLabel}</span>}
            </div>

            <h4 className='mt-1.5 text-[15px] font-semibold leading-snug text-[#0A0A0A]'>{issue.title}</h4>

            {issue.evidence && (
                <blockquote className='mt-2 rounded-lg border border-black/10 bg-[#fafafa] px-3 py-2 font-serif text-sm leading-6 text-black/80 [overflow-wrap:anywhere]'>
                    <span className='underline decoration-red-500/80 decoration-wavy decoration-[1.5px] underline-offset-4'>{issue.evidence}</span>
                </blockquote>
            )}

            <dl className='mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm leading-6'>
                {issue.why && (
                    <>
                        <dt className='font-semibold text-[#0A0A0A]'>Why</dt>
                        <dd className='text-black/70'>{issue.why}</dd>
                    </>
                )}
                <dt className='font-semibold text-[#0A0A0A]'>How</dt>
                <dd className='text-black/70'>{issue.fix}</dd>
            </dl>

            <div className='mt-3 flex flex-wrap items-start gap-2'>
                {section && <AiRewrite issue={issue} section={section} profile={profile} targetRole={targetRole} coins={coins} onBalance={onBalance} />}
                <Link to="/resume" className={ACTION}><FiEdit3 aria-hidden="true" /> Fix in builder</Link>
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
        <section aria-labelledby="fixes-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="fixes-heading" className={PANEL_TITLE}>Fix these first</h3>
                {available > 0 && <span className={PANEL_META}>About +{available} marks available</span>}
            </div>

            <ol className='mt-1'>
                {top.map((issue) => (
                    <FixItem
                        key={issue.id}
                        issue={issue}
                        categoryLabel={categoryLabels[issue.category]}
                        profile={report.profile}
                        targetRole={report.targetRole}
                        coins={pricing["resume-assist"]?.coins}
                        onBalance={onBalance}
                    />
                ))}
            </ol>

            {more.length > 0 && (
                <div className='border-t border-dashed border-black/15 pt-3'>
                    <h4 className='text-xs font-semibold uppercase tracking-wide text-black/60'>Also noted</h4>
                    <ul className='mt-2 space-y-2 text-sm leading-6'>
                        {more.map((issue) => (
                            <li key={issue.id} className='flex items-start justify-between gap-3'>
                                <span className='text-black/75'><span className='font-medium text-[#0A0A0A]'>{issue.title}.</span> {issue.fix}</span>
                                {gainLabel(issue.gain) && <span className='shrink-0 text-xs font-semibold text-violet-700'>{gainLabel(issue.gain)}</span>}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    )
}

export default FixList
