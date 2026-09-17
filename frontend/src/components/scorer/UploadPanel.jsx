import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { motion, useReducedMotion } from 'motion/react'
import { FiCheck, FiLoader, FiUploadCloud } from 'react-icons/fi'
import { uploadResume } from '../../apis/resume.api'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { setResume } from '../../redux/resumeSlice'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import { ANALYSIS_STAGES, fileProblem, stageAt } from './reportView'

/** Where the analysis is, so a 10–60 second wait doesn't look frozen. */
function Progress({ startedAt }) {
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 500)
        return () => clearInterval(timer)
    }, [])

    const current = stageAt(now - startedAt)

    return (
        <ol aria-live="polite" className='mt-5 space-y-2'>
            {ANALYSIS_STAGES.map((stage, index) => {
                const done = index < current
                const active = index === current

                return (
                    <li key={stage.label} className={`flex items-center gap-2.5 text-sm ${done || active ? "text-white" : "text-white/55"}`}>
                        {done
                            ? <FiCheck aria-hidden="true" className='text-green-400' />
                            : active
                                ? <FiLoader aria-hidden="true" className='motion-safe:animate-spin' />
                                : <span aria-hidden="true" className='inline-block h-3.5 w-3.5 rounded-full border border-white/30' />}
                        <span>{stage.label}{active ? "…" : ""}</span>
                    </li>
                )
            })}
        </ol>
    )
}

/** Upload form: an optional target role, one PDF, then staged progress until the report is ready. */
function UploadPanel({ defaultRole = "", hasExisting = false, onCancel, onUploaded, onBalance }) {
    const dispatch = useDispatch()
    const pricing = usePricing()
    const reduceMotion = useReducedMotion()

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
        <section className='flex min-h-[calc(100dvh-3rem)] items-center justify-center px-4 py-10'>
            <motion.form
                onSubmit={submit}
                noValidate
                initial={reduceMotion ? false : { y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className='w-full max-w-md rounded-3xl bg-[#0A0A0A] p-5 text-white shadow-[0_12px_40px_rgba(0,0,0,0.18)] sm:p-7'>

                <h1 className='text-xl font-bold'>{hasExisting ? "Upload a new version" : "Upload your resume"}</h1>
                <p className='mt-1 text-sm leading-6 text-white/65'>
                    Marked out of 100 for fresher and entry-level roles, with the exact lines to fix.
                </p>

                <label htmlFor={roleId} className='mt-5 block text-xs font-semibold uppercase tracking-wide text-white/70'>
                    Target role <span className='font-normal normal-case text-white/60'>(optional)</span>
                </label>
                <input
                    id={roleId}
                    value={targetRole}
                    onChange={(event) => setTargetRole(event.target.value)}
                    maxLength={120}
                    disabled={loading}
                    autoComplete="off"
                    placeholder='e.g. Full Stack Developer'
                    className='mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm text-white placeholder-white/40 outline-none transition focus:border-white/60 disabled:opacity-60'
                />
                <p className='mt-1 text-xs leading-5 text-white/60'>Skills are judged against this role. Leave it blank to use the role your resume fits best.</p>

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
                        if (!loading) choose(event.dataTransfer.files?.[0])
                    }}
                    className={`mt-5 flex h-40 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 text-center transition has-[:focus-visible]:border-white ${dragging || file ? "border-white/50 bg-white/[0.07]" : "border-white/20 bg-white/[0.03] hover:border-white/35"} ${loading ? "pointer-events-none opacity-60" : ""}`}>
                    <FiUploadCloud aria-hidden="true" className={`mb-2.5 text-4xl ${file ? "text-white" : "text-white/55"}`} />
                    <span className='text-sm font-medium text-white/90 [overflow-wrap:anywhere]'>{file ? file.name : "Click to choose, or drop your PDF here"}</span>
                    <span className='mt-1 text-xs text-white/60'>PDF only · up to 20 MB · text-based, not a scan</span>
                    <input
                        id={fileId}
                        type='file'
                        accept='.pdf,application/pdf'
                        className='sr-only'
                        disabled={loading}
                        aria-describedby={error ? errorId : undefined}
                        onChange={(event) => choose(event.target.files?.[0])}
                    />
                </label>

                {error && (
                    <p id={errorId} role="alert" className='mt-3 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200'>
                        {error.message}
                        {error.needsCoins && <> <Link to="/billing" className='font-semibold text-white underline underline-offset-2'>Buy coins</Link></>}
                    </p>
                )}

                {loading ? (
                    <Progress startedAt={startedAt} />
                ) : (
                    <button type="submit" disabled={!file}
                        className='mt-5 h-11 w-full rounded-xl bg-white text-sm font-semibold text-[#0A0A0A] transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-40'>
                        {`Analyze resume${costLabel(pricing["resume-analysis"]?.coins)}`}
                    </button>
                )}

                <p className='mt-2 text-center text-xs text-white/60'>Uploading the same file for the same role again is free.</p>

                {hasExisting && !loading && (
                    <button type="button" onClick={onCancel} className='mt-3 w-full text-center text-sm text-white/70 hover:text-white'>
                        Cancel and keep my current report
                    </button>
                )}
            </motion.form>
        </section>
    )
}

export default UploadPanel
