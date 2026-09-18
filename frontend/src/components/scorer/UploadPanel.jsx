import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { Check, Upload } from 'lucide-react'
import { uploadResume } from '../../apis/resume.api'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { setResume } from '../../redux/resumeSlice'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import { button, FIELD_LABEL, INPUT } from '../controls'
import { ANALYSIS_STAGES, fileProblem, stageAt } from './reportView'

/**
 * Marking takes up to a minute, so the wait names its steps: an ink panel with
 * a 2px progress rule and a four-item checklist — done items checked in
 * accent-300, the current one in accent-200, the rest faded.
 */
function Progress({ startedAt }) {
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 500)
        return () => clearInterval(timer)
    }, [])

    const current = stageAt(now - startedAt)
    const width = `${((current + 1) / ANALYSIS_STAGES.length) * 100}%`

    return (
        <div className='rounded-[4px] bg-[var(--color-ink)] p-[var(--space-6)] text-[var(--ink-text)]'>
            <p className='m-0 font-display text-[19px] font-semibold'>Marking your resume</p>

            <div className='mt-[var(--space-3)] h-[2px] bg-[rgba(243,242,242,0.18)]' aria-hidden="true">
                <div className='h-[2px] bg-[var(--color-accent)] transition-[width] duration-200 ease-out' style={{ width }} />
            </div>

            <ol aria-live="polite" className='m-0 mt-[var(--space-4)] flex list-none flex-col gap-[var(--space-2)] p-0 text-[14px]'>
                {ANALYSIS_STAGES.map((stage, index) => {
                    const done = index < current
                    const active = index === current

                    return (
                        <li
                            key={stage.label}
                            className={`flex items-center gap-[var(--space-2)] ${
                                done ? "text-[var(--color-accent-300)]" : active ? "text-[var(--color-accent-200)]" : "text-[var(--ink-text-45)]"
                            }`}
                        >
                            {done ? (
                                <Check size={14} strokeWidth={2} aria-hidden="true" />
                            ) : (
                                <span aria-hidden="true" className='inline-block w-[14px] text-center'>·</span>
                            )}
                            <span>
                                {stage.label}
                                {active ? "…" : ""}
                            </span>
                        </li>
                    )
                })}
            </ol>

            <p className='m-0 mt-[var(--space-4)] border-t border-[var(--ink-rule)] pt-[var(--space-3)] text-[12px] text-[var(--ink-text-55)]'>
                Any charge is held, and refunded in full if this fails.
            </p>
        </div>
    )
}

/** Upload form: an optional target role, one PDF, then staged progress until the report is ready. */
function UploadPanel({ defaultRole = "", hasExisting = false, onCancel, onUploaded, onBalance }) {
    const dispatch = useDispatch()
    const pricing = usePricing()

    const roleId = useId()
    const fileId = useId()
    const errorId = useId()

    const [file, setFile] = useState(null)
    const [targetRole, setTargetRole] = useState(defaultRole)
    const [dragging, setDragging] = useState(false)
    const [startedAt, setStartedAt] = useState(null)
    const [error, setError] = useState(null)

    const loading = startedAt !== null

    const choose = (candidate) => {
        if (!candidate) return

        const problem = fileProblem(candidate)
        setError(problem ? { message: problem } : null)
        setFile(problem ? null : candidate)
    }

    const submit = async (event) => {
        event.preventDefault()

        const problem = fileProblem(file)

        if (problem) {
            setError({ message: problem })
            return
        }

        setError(null)
        setStartedAt(Date.now())

        try {
            const result = await uploadResume(file, { targetRole })

            if (typeof result?.interviewCoin === "number") onBalance?.(result.interviewCoin)

            dispatch(setResume(result?.data ?? null))
            onUploaded?.(result)
        } catch (uploadError) {
            setError({
                message: errorMessage(uploadError, "Upload failed. Please try again."),
                needsCoins: isInsufficientCoins(uploadError),
            })
            setStartedAt(null)
        }
    }

    return (
        <section className='mx-auto w-full max-w-[620px] px-[var(--space-4)] py-[var(--space-8)] md:py-[var(--space-10)]'>
            <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>Resume scorer</p>
            <h1 className='m-0 font-display text-[30px] font-normal leading-[1.1] tracking-[-0.02em] md:text-[34px]'>
                {hasExisting ? "Upload a new version" : "Add a resume to score it"}
            </h1>
            <p className='m-0 mt-[var(--space-2)] max-w-[56ch] text-[15px] leading-[1.75] text-[var(--text-70)]'>
                Marked out of 100 for fresher and entry-level roles, with the exact lines to fix.
                {Number.isFinite(pricing["resume-analysis"]?.coins) ? ` The report costs ${pricing["resume-analysis"].coins} coins; ` : " "}
                the same file for the same role again is free.
            </p>

            {loading ? (
                <div className='mt-[var(--space-6)]'>
                    <Progress startedAt={startedAt} />
                </div>
            ) : (
                <form onSubmit={submit} noValidate className='mt-[var(--space-6)] flex flex-col gap-[var(--space-5)]'>
                    <div>
                        <label htmlFor={roleId} className={FIELD_LABEL}>
                            Target role <span className='normal-case tracking-normal text-[var(--text-50)]'>(optional)</span>
                        </label>
                        <input
                            id={roleId}
                            value={targetRole}
                            onChange={(event) => setTargetRole(event.target.value)}
                            maxLength={120}
                            autoComplete="off"
                            placeholder='e.g. Full Stack Developer'
                            className={`${INPUT} min-h-[44px] text-[16px]`}
                        />
                        <p className='m-0 mt-[6px] text-[12px] text-[var(--text-55)]'>
                            Skills are judged against this role. Leave it blank to use the role your resume fits best.
                        </p>
                    </div>

                    <label
                        htmlFor={fileId}
                        onDragOver={(event) => {
                            event.preventDefault()
                            setDragging(true)
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(event) => {
                            event.preventDefault()
                            setDragging(false)
                            choose(event.dataTransfer.files?.[0])
                        }}
                        className={`flex min-h-[160px] cursor-pointer flex-col items-center justify-center rounded-[4px] border border-dashed px-[var(--space-4)] text-center has-[:focus-visible]:border-[var(--color-accent)] ${
                            dragging || file
                                ? "border-[var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_6%,transparent)]"
                                : "border-[color-mix(in_srgb,var(--color-text)_30%,transparent)] hover:border-[var(--color-accent)]"
                        }`}
                    >
                        <Upload size={22} strokeWidth={1.5} aria-hidden="true" className='mb-[var(--space-2)] text-[var(--color-accent-700)]' />
                        <span className='text-[15px] [overflow-wrap:anywhere]'>{file ? file.name : "Drop a PDF here, or choose a file"}</span>
                        <span className='mt-[var(--space-1)] text-[12px] text-[var(--text-55)]'>
                            PDF up to 20 MB · text is read on upload · scanned pages cannot be marked
                        </span>
                        <input
                            id={fileId}
                            type='file'
                            accept='.pdf,application/pdf'
                            className='sr-only'
                            aria-describedby={error ? errorId : undefined}
                            onChange={(event) => choose(event.target.files?.[0])}
                        />
                    </label>

                    {error && (
                        <p id={errorId} role="alert" className='m-0 border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[14px] leading-[1.6] text-[var(--color-accent-800)]'>
                            {error.message}
                            {error.needsCoins && (
                                <>
                                    {" "}
                                    <Link to="/billing" className='font-semibold text-[var(--color-accent-700)] underline underline-offset-2'>Buy coins</Link>
                                </>
                            )}
                        </p>
                    )}

                    <div className='flex flex-wrap items-center gap-[var(--space-3)]'>
                        <button type="submit" disabled={!file} className={button("primary")}>
                            {`Analyse resume${costLabel(pricing["resume-analysis"]?.coins)}`}
                        </button>
                        {hasExisting && (
                            <button type="button" onClick={onCancel} className={button("ghost")}>
                                Cancel and keep my current report
                            </button>
                        )}
                    </div>
                </form>
            )}
        </section>
    )
}

export default UploadPanel
