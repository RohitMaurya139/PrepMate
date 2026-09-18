import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Pencil, Upload } from 'lucide-react'
import { upgradeReport } from '../../apis/resume.api'
import { errorMessage } from '../../utils/axios'
import { button, NOTICE, PANEL as CARD } from '../controls'
import { MAX_RESUMES } from '../resumeLibrary/libraryFormat'
import AtsChecks from './AtsChecks'
import CategoryMarks from './CategoryMarks'
import DeleteResume from './DeleteResume'
import FixList from './FixList'
import ParsedProfile from './ParsedProfile'
import Rewrites from './Rewrites'
import RoleSkills from './RoleSkills'
import ScoreHero from './ScoreHero'
import { formatLongDay, hasReport, pagesLabel } from './reportView'
import { PANEL, PANEL_TITLE } from './ui'

/** A note that sits under the header: what was read, and what was not. */
function Note({ children }) {
    return (
        <p className='m-0 flex gap-[var(--space-2)] rounded-[4px] border border-[var(--color-divider)] px-[var(--space-4)] py-[var(--space-2)] text-[13px] leading-[1.6] text-[var(--text-70)]'>
            <AlertCircle size={15} strokeWidth={1.5} className='mt-[3px] shrink-0 text-[var(--color-accent-700)]' aria-hidden="true" />
            <span>{children}</span>
        </p>
    )
}

function Strengths({ strengths }) {
    return (
        <section aria-labelledby="strengths-heading" className={PANEL}>
            <h3 id="strengths-heading" className={`${PANEL_TITLE} mb-[11px]`}>What's working</h3>
            <ul className='m-0 flex list-none flex-col gap-[11px] p-0 text-[13px] leading-[1.6]'>
                {strengths.map((strength) => (
                    <li key={strength.point}>
                        <p className='m-0'>{strength.point}</p>
                        {strength.evidence && (
                            <p className='m-0 mt-[2px] italic text-[var(--text-60)]'>“{strength.evidence}”</p>
                        )}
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
        <div className='mx-auto max-w-[1280px] px-[var(--space-4)] py-[var(--space-6)] md:px-[var(--space-8)]'>
            <section className={NOTICE}>
                <p className='m-0'>
                    <strong className='font-semibold'>
                        This analysis used the old scorer{Number.isFinite(resume.score) ? ` (${resume.score}/100)` : ""}.
                    </strong>{" "}
                    Get the new report free, with marks by category, ATS checks and the exact lines to fix, from the resume you already uploaded.
                </p>
                {upgrading && (
                    <p role="status" className='m-0 mt-[var(--space-1)] text-[13px] text-[var(--text-60)]'>
                        Re-scoring your resume. This can take up to a minute.
                    </p>
                )}
                {error && <p role="alert" className='m-0 mt-[var(--space-1)] text-[13px] text-[var(--color-accent-800)]'>{error}</p>}
                <div className='mt-[var(--space-3)] flex flex-wrap gap-[var(--space-2)]'>
                    <button type="button" onClick={upgrade} disabled={upgrading} className={button("primary", "sm")}>
                        {upgrading ? "Re-scoring…" : "Get the new report free"}
                    </button>
                    <button type="button" onClick={onReplace} disabled={upgrading} className={button("secondary", "sm")}>
                        Upload a new version
                    </button>
                </div>
            </section>

            {lists.length > 0 && (
                <div className='mt-[var(--space-6)] grid items-start gap-[var(--space-4)] [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]'>
                    {lists.map(([title, items]) => (
                        <section key={title} className={CARD}>
                            <h3 className={`${PANEL_TITLE} mb-[var(--space-2)]`}>{title}</h3>
                            <ul className='m-0 list-disc pl-[var(--space-4)] text-[14px] leading-[1.7] text-[var(--text-70)]'>
                                {items.map((item) => <li key={item}>{item}</li>)}
                            </ul>
                        </section>
                    ))}
                </div>
            )}
        </div>
    )
}

/**
 * The analysed-resume view: score first, then the ranked fixes, with marks,
 * checks and strengths in the margin. Older analyses get the legacy view. The
 * page owns the library, so uploading another resume, deleting this one and
 * showing a re-scored report are its callbacks.
 */
function ScorerReport({
    resume,
    title,
    resumeCount = 0,
    notice,
    canUploadAnother = true,
    onReplace,
    onDelete,
    onDeleted,
    onRescored,
    onBalance,
}) {
    const [upgradeNotice, setUpgradeNotice] = useState("")

    const report = hasReport(resume) ? resume.report : null
    const analysedOn = formatLongDay(report?.analysedAt ?? resume.updatedAt)
    const shownNotice = notice || upgradeNotice

    const meta = [
        report?.targetRole ? `Marked for ${report.targetRole}` : "",
        pagesLabel(report?.facts?.pageCount),
        resumeCount ? `${resumeCount} of ${MAX_RESUMES} resumes kept` : "",
    ].filter(Boolean)

    const showUpgraded = (result) => {
        setUpgradeNotice(result?.message ?? "")
        onRescored?.(result)
    }

    return (
        <div className='pb-[var(--space-10)]'>
            <header className='flex flex-wrap items-end justify-between gap-[var(--space-6)] border-b border-[var(--color-divider)] px-[var(--space-4)] pb-[var(--space-4)] pt-[var(--space-6)] md:px-[var(--space-8)]'>
                <div className='min-w-0'>
                    <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>
                        Resume analysis{analysedOn ? ` · ${analysedOn}` : ""}
                    </p>
                    <h1 className='m-0 mb-[var(--space-1)] font-display text-[26px] font-normal leading-[1.15] tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[30px]'>
                        {title || resume.name || "Your resume"}
                    </h1>
                    {meta.length > 0 && <p className='m-0 text-[13px] text-[var(--text-60)]'>{meta.join(" · ")}</p>}
                </div>

                <div className='flex flex-wrap gap-[var(--space-2)]'>
                    <Link to="/resume" className={button("primary", "sm")}>
                        <Pencil size={14} strokeWidth={1.6} aria-hidden="true" /> Fix in builder
                    </Link>
                    <Link to="/jd-match" className={button("secondary", "sm")}>Match a job</Link>
                    <button
                        type="button"
                        onClick={onReplace}
                        disabled={!canUploadAnother}
                        title={canUploadAnother ? undefined : `You can keep up to ${MAX_RESUMES} resumes. Delete one first.`}
                        className={button("secondary", "sm")}
                    >
                        <Upload size={14} strokeWidth={1.6} aria-hidden="true" /> Upload another
                    </button>
                </div>
            </header>

            {(shownNotice || report?.truncated || report?.upgradedFromStoredText) && (
                <div className='flex flex-col gap-[var(--space-2)] px-[var(--space-4)] pt-[var(--space-4)] md:px-[var(--space-8)]'>
                    {shownNotice && (
                        <p role="status" className='m-0 rounded-[4px] border border-[var(--color-accent-500)] px-[var(--space-4)] py-[var(--space-2)] text-[13px] leading-[1.6]'>
                            {shownNotice}
                        </p>
                    )}
                    {report?.truncated && (
                        <Note>
                            Your resume is longer than 20,000 characters, so the end of it wasn't read. Shorten it to one or two pages for a complete report.
                        </Note>
                    )}
                    {report?.upgradedFromStoredText && (
                        <Note>
                            This report was re-scored from the text saved at your earlier upload, so the page-count and clickable-link checks were skipped. Upload the PDF again to include them.
                        </Note>
                    )}
                </div>
            )}

            {report ? (
                <>
                    <div className={shownNotice || report.truncated || report.upgradedFromStoredText ? 'mt-[var(--space-4)]' : ''}>
                        <ScoreHero report={report} />
                    </div>

                    <div className='grid max-w-[1280px] items-start gap-[var(--space-8)] px-[var(--space-4)] pt-[var(--space-8)] md:px-[var(--space-8)] lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]'>
                        <div className='min-w-0'>
                            <FixList report={report} onBalance={onBalance} />
                            <RoleSkills skills={report.skills} targetRole={report.targetRole} />
                            <Rewrites rewrites={report.rewrites} />
                            <ParsedProfile profile={report.profile} />
                            <DeleteResume onDelete={onDelete} onDeleted={onDeleted} />
                        </div>

                        {/* The margin. Sticky on a wide screen; below the fixes on a narrow one. */}
                        <aside className='flex flex-col gap-[var(--space-5)] lg:sticky lg:top-[var(--space-6)]'>
                            <CategoryMarks categories={report.categories} score={report.score} />
                            <AtsChecks checks={report.checks ?? []} />
                            {report.strengths?.length > 0 && <Strengths strengths={report.strengths} />}
                        </aside>
                    </div>
                </>
            ) : (
                <>
                    <LegacyReport resume={resume} onReplace={onReplace} onUpgraded={showUpgraded} />
                    <div className='mx-auto max-w-[1280px] px-[var(--space-4)] md:px-[var(--space-8)]'>
                        <DeleteResume onDelete={onDelete} onDeleted={onDeleted} />
                    </div>
                </>
            )}
        </div>
    )
}

export default ScorerReport
