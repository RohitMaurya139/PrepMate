import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiCheckCircle, FiEdit3, FiLoader, FiRefreshCw } from 'react-icons/fi'
import { upgradeReport } from '../../apis/resume.api'
import { errorMessage } from '../../utils/axios'
import AtsChecks from './AtsChecks'
import CategoryMarks from './CategoryMarks'
import DeleteResume from './DeleteResume'
import FixList from './FixList'
import ParsedProfile from './ParsedProfile'
import Rewrites from './Rewrites'
import RoleSkills from './RoleSkills'
import ScoreHero from './ScoreHero'
import { formatDay, hasReport } from './reportView'
import { PANEL, PANEL_HEADER, PANEL_TITLE } from './ui'

const PRIMARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-sm font-semibold text-white transition hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-60'
const SECONDARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3.5 text-sm font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-60'
const NOTE = 'rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900'

function Strengths({ strengths }) {
    return (
        <section aria-labelledby="strengths-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="strengths-heading" className={PANEL_TITLE}>What's working</h3>
            </div>
            <ul className='mt-3 space-y-2.5'>
                {strengths.map((strength) => (
                    <li key={strength.point} className='grid grid-cols-[16px_minmax(0,1fr)] gap-2 text-sm'>
                        <FiCheckCircle className='mt-1 text-green-700' aria-hidden="true" />
                        <div>
                            <p className='text-[#0A0A0A]'>{strength.point}</p>
                            {strength.evidence && <p className='mt-0.5 font-serif text-[13px] leading-5 text-black/60'>“{strength.evidence}”</p>}
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    )
}

/**
 * Analyses made before the marking scheme: offer the one free re-score from the
 * text saved at upload, or a fresh upload, and show what the old analysis had.
 */
function LegacyReport({ resume, onReplace, onUpgraded }) {
    const [upgrading, setUpgrading] = useState(false)
    const [error, setError] = useState("")

    const upgrade = async () => {
        setUpgrading(true)
        setError("")

        try {
            // This resume, not simply the default: the library can hold several.
            const result = await upgradeReport({ resumeId: resume._id })
            // The page swaps to the new report, so this component unmounts here.
            onUpgraded?.(result)
        } catch (failure) {
            setError(errorMessage(failure, "Your new report couldn't be prepared. Please try again."))
            setUpgrading(false)
        }
    }

    const lists = [
        ["Strengths", resume.strengths],
        ["Weaknesses", resume.weaknesses],
        ["Missing skills", resume.missingSkills],
        ["Recommendations", resume.recommendations],
    ].filter(([, items]) => items?.length)

    return (
        <>
            <section className={`${PANEL} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
                <div className='text-sm leading-6 text-black/75'>
                    <p>
                        <strong className='text-[#0A0A0A]'>This analysis used the old scorer{Number.isFinite(resume.score) ? ` (${resume.score}/100)` : ""}.</strong>{" "}
                        Get the new report free, with marks by category, ATS checks and the exact lines to fix, from the resume you already uploaded.
                    </p>
                    {upgrading && (
                        <p role="status" className='mt-1 flex items-center gap-2 text-black/60'>
                            <FiLoader className='motion-safe:animate-spin' aria-hidden="true" /> Re-scoring your resume. This can take up to a minute.
                        </p>
                    )}
                    {error && <p role="alert" className='mt-1 text-red-700'>{error}</p>}
                </div>
                <div className='flex shrink-0 flex-wrap gap-2'>
                    <button type="button" onClick={upgrade} disabled={upgrading} className={PRIMARY}>
                        {upgrading ? "Re-scoring…" : "Get the new report free"}
                    </button>
                    <button type="button" onClick={onReplace} disabled={upgrading} className={SECONDARY}>
                        <FiRefreshCw aria-hidden="true" /> Upload a new version
                    </button>
                </div>
            </section>

            {lists.length > 0 && (
                <div className='grid gap-4 md:grid-cols-2 md:items-start'>
                    {lists.map(([title, items]) => (
                        <section key={title} className={PANEL}>
                            <h3 className={PANEL_TITLE}>{title}</h3>
                            <ul className='mt-2.5 list-disc space-y-1 pl-4 text-sm leading-6 text-black/75'>
                                {items.map((item) => <li key={item}>{item}</li>)}
                            </ul>
                        </section>
                    ))}
                </div>
            )}
        </>
    )
}

/**
 * The analysed-resume view: the marking-scheme report, or the legacy view for
 * older analyses. The page owns the library, so uploading another resume,
 * deleting this one and showing a re-scored report are its callbacks.
 */
function ScorerReport({ resume, notice, canUploadAnother = true, onReplace, onDelete, onDeleted, onRescored, onBalance }) {
    const [upgradeNotice, setUpgradeNotice] = useState("")

    const report = hasReport(resume) ? resume.report : null
    const analysedOn = formatDay(report?.analysedAt ?? resume.updatedAt)
    const shownNotice = notice || upgradeNotice

    const showStrengths = Boolean(report?.strengths?.length)
    const showSkills = Boolean((report?.skills?.found?.length ?? 0) + (report?.skills?.missing?.length ?? 0))

    const showUpgraded = (result) => {
        setUpgradeNotice(result?.message ?? "")
        onRescored?.(result)
    }

    return (
        <div className='mx-auto max-w-6xl space-y-4 px-4 pb-12 pt-6 sm:px-6'>
            <header className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
                <div className='min-w-0'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-black/60'>
                        Resume analysis{analysedOn ? ` · ${analysedOn}` : ""}
                    </p>
                    <h1 className='mt-0.5 text-2xl font-bold text-[#0A0A0A] [overflow-wrap:anywhere]'>{resume.name || "Your resume"}</h1>
                </div>
                <div className='flex flex-wrap gap-2'>
                    <Link to="/resume" className={PRIMARY}><FiEdit3 aria-hidden="true" /> Fix in builder</Link>
                    <Link to="/jd-match" className={SECONDARY}>Match a job <FiArrowRight aria-hidden="true" /></Link>
                    <button type="button" onClick={onReplace} disabled={!canUploadAnother}
                        title={canUploadAnother ? undefined : "You can keep up to 5 resumes. Delete one first."}
                        className={SECONDARY}>
                        <FiRefreshCw aria-hidden="true" /> Upload another
                    </button>
                </div>
            </header>

            {shownNotice && (
                <p role="status" className='rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800'>{shownNotice}</p>
            )}

            {report?.truncated && (
                <p className={NOTE}>
                    Your resume is longer than 20,000 characters, so the end of it wasn't read. Shorten it to one or two pages for a complete report.
                </p>
            )}

            {report?.upgradedFromStoredText && (
                <p className={NOTE}>
                    This report was re-scored from the text saved at your earlier upload, so the page-count and clickable-link checks were skipped. Upload the PDF again to include them.
                </p>
            )}

            {report ? (
                <>
                    <ScoreHero report={report} />

                    <div className='grid gap-4 lg:grid-cols-2 lg:items-start'>
                        <CategoryMarks categories={report.categories} score={report.score} />
                        <AtsChecks checks={report.checks ?? []} />
                    </div>

                    <FixList report={report} onBalance={onBalance} />

                    {(showStrengths || showSkills) && (
                        <div className={showStrengths && showSkills ? 'grid gap-4 lg:grid-cols-2 lg:items-start' : 'grid gap-4'}>
                            {showStrengths && <Strengths strengths={report.strengths} />}
                            {showSkills && <RoleSkills skills={report.skills} targetRole={report.targetRole} />}
                        </div>
                    )}

                    <Rewrites rewrites={report.rewrites} />
                    <ParsedProfile profile={report.profile} />
                </>
            ) : (
                <LegacyReport resume={resume} onReplace={onReplace} onUpgraded={showUpgraded} />
            )}

            <DeleteResume onDelete={onDelete} onDeleted={onDeleted} />
        </div>
    )
}

export default ScorerReport
