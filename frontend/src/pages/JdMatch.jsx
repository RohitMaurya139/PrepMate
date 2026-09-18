import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, AlertTriangle, Check, Target } from 'lucide-react'
import AppShell from '../components/AppShell'
import { button, FIELD_LABEL, INPUT } from '../components/controls'
import MatchResult from '../components/jdMatch/MatchResult'
import ResumePicker from '../components/resumeLibrary/ResumePicker'
import { describeFit, selectedResumeId } from '../components/resumeLibrary/libraryFormat'
import { useResumeLibrary } from '../components/resumeLibrary/useResumeLibrary'
import { formatDay } from '../components/scorer/reportView'
import { getJobMatches, matchJobDescription, previewJobMatch } from '../apis/career.api'
import { costLabel, usePricing } from '../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../utils/axios'

/** Mirrors the resume service's validation. */
const MIN_CHARS = 200
const MAX_CHARS = 15000

/** How long typing must pause before the free keyword check runs. */
const PREVIEW_DELAY_MS = 800

/**
 * The free keyword check's result, as one line under the description.
 *
 * It was a coloured box (amber, grey or green — the FIT_STYLES map). The tone
 * is now a ramp step, an icon and the words: good overlap in accent-700 with a
 * check, low overlap in body ink, an unrelated resume in accent-800 with a
 * warning triangle. describeFit, and its wording, are unchanged.
 */
const FIT_LOOK = {
    ok: { Icon: Check, className: "text-[var(--color-accent-700)]" },
    caution: { Icon: AlertCircle, className: "text-[var(--text-70)]" },
    warning: { Icon: AlertTriangle, className: "text-[var(--color-accent-800)]" },
}

function KeywordCheck({ fit }) {
    const { Icon, className } = FIT_LOOK[fit.tone] ?? FIT_LOOK.caution

    return (
        <span className={`inline-flex items-start gap-[6px] text-[12px] leading-[1.5] ${className}`}>
            <Icon size={14} strokeWidth={1.8} className='mt-[2px] shrink-0' aria-hidden="true" />
            <span>
                <span className='font-semibold'>Keyword check:</span> {fit.detail}
            </span>
        </span>
    )
}

function JdMatch({ user, setUser, onSignOut }) {
    const pricing = usePricing()
    const library = useResumeLibrary()

    const descriptionId = useId()
    const titleId = useId()
    const companyId = useId()
    const resultRef = useRef(null)

    const [chosenId, setChosenId] = useState(null)
    const [uploading, setUploading] = useState(false)
    const [uploadError, setUploadError] = useState(null)
    const [jobDescription, setJobDescription] = useState("")
    const [jobTitle, setJobTitle] = useState("")
    const [company, setCompany] = useState("")
    const [preview, setPreview] = useState({ key: null, data: null })
    const [askingKey, setAskingKey] = useState(null)
    const [confirmedKey, setConfirmedKey] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [status, setStatus] = useState("")
    const [match, setMatch] = useState(null)
    const [history, setHistory] = useState([])

    useEffect(() => {
        let cancelled = false

        getJobMatches()
            .then((response) => { if (!cancelled) setHistory(response?.data ?? []) })
            .catch(() => { if (!cancelled) setHistory([]) })

        return () => { cancelled = true }
    }, [])

    const selectedId = selectedResumeId(library.items, chosenId)
    const selectedResume = library.items.find((item) => item._id === selectedId) ?? null
    const trimmed = jobDescription.trim()
    const length = trimmed.length
    const lengthOk = length >= MIN_CHARS && length <= MAX_CHARS

    // A preview or a confirmation belongs to one (resume, description) pair, so
    // changing either makes it stale on the next render, without an effect to reset it.
    const previewKey = selectedId && lengthOk ? `${selectedId}:${trimmed}` : null

    useEffect(() => {
        if (!previewKey) return undefined

        let cancelled = false

        const timer = setTimeout(() => {
            previewJobMatch({ resumeId: selectedId, jobDescription: trimmed })
                .then((response) => { if (!cancelled) setPreview({ key: previewKey, data: response?.data ?? null }) })
                // The check is a convenience: when it fails, the page simply shows no notice.
                .catch(() => { if (!cancelled) setPreview({ key: previewKey, data: null }) })
        }, PREVIEW_DELAY_MS)

        return () => {
            cancelled = true
            clearTimeout(timer)
        }
    }, [previewKey, selectedId, trimmed])

    const fit = preview.key === previewKey ? describeFit(preview.data) : null
    const asking = askingKey !== null && askingKey === previewKey
    const canAnalyse = Boolean(selectedId) && lengthOk && !loading && !uploading
    const matchCost = costLabel(pricing["jd-match"]?.coins)

    const upload = async (file) => {
        setUploading(true)
        setUploadError(null)

        try {
            const created = await library.add(file)
            if (created?._id) setChosenId(created._id)
        } catch (uploadFailure) {
            setUploadError(errorMessage(uploadFailure, "That PDF could not be added. Please try again."))
        } finally {
            setUploading(false)
        }
    }

    /** On narrow screens the report renders below the form, out of sight. */
    const showResult = () => {
        requestAnimationFrame(() => {
            const node = resultRef.current

            if (!node) return

            node.focus({ preventScroll: true })

            if (window.matchMedia("(max-width: 1023px)").matches) {
                node.scrollIntoView({ behavior: "smooth", block: "start" })
            }
        })
    }

    const runAnalysis = async () => {
        setLoading(true)
        setError(null)
        setStatus("")

        try {
            const response = await matchJobDescription({ resumeId: selectedId, jobDescription, jobTitle, company })

            if (typeof response?.interviewCoin === "number") {
                setUser((prev) => ({ ...prev, interviewCoin: response.interviewCoin }))
            }

            setMatch(response.data)
            setHistory((previous) => [response.data, ...previous.filter((item) => item._id !== response.data._id)].slice(0, 10))
            setStatus(`Match report ready: ${response.data.matchScore} out of 100.`)
            showResult()
        } catch (analyseError) {
            setError({
                message: errorMessage(analyseError, "Could not analyse this job description. Please try again."),
                needsCoins: isInsufficientCoins(analyseError),
            })
        } finally {
            setLoading(false)
        }
    }

    const analyse = () => {
        if (!canAnalyse) return

        // An unrelated resume costs a confirmation before it costs coins.
        if (fit?.tone === "warning" && confirmedKey !== previewKey) {
            setAskingKey(previewKey)
            return
        }

        runAnalysis()
    }

    const matchAnyway = () => {
        setConfirmedKey(previewKey)
        setAskingKey(null)
        runAnalysis()
    }

    const openFromHistory = (item) => {
        setMatch(item)
        showResult()
    }

    const matchCoins = pricing["jd-match"]?.coins

    return (
        <AppShell user={user} onSignOut={onSignOut ?? (() => setUser(null))}>
            <div className='max-w-[1340px] px-[var(--space-4)] py-[var(--space-6)] md:p-[var(--space-8)]'>
                <header className='border-b border-[var(--color-divider)] pb-[var(--space-4)]'>
                    <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>JD match</p>
                    <h1 className='m-0 mb-[var(--space-2)] font-display text-[30px] font-normal leading-[1.1] tracking-[-0.02em] md:text-[34px]'>
                        Set a resume against a job
                    </h1>
                    <p className='m-0 max-w-[66ch] text-[15px] leading-[1.75] text-[var(--text-70)]'>
                        The keyword check runs free as you paste.
                        {Number.isFinite(matchCoins) ? ` The full analysis costs ${matchCoins} coins and returns` : " The full analysis returns"} the
                        missing keywords, the gaps worth closing, and bullets rewritten in the job's own language.
                    </p>
                </header>

                <div className='mt-[var(--space-6)] grid items-start gap-[var(--space-8)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'>
                    <section className='flex flex-col gap-[var(--space-5)]'>
                        <ResumePicker
                            items={library.items}
                            loaded={library.loaded}
                            selectedId={selectedId}
                            onSelect={setChosenId}
                            onUpload={upload}
                            uploading={uploading}
                            uploadError={uploadError}
                        />

                        {library.loadError && (
                            <p role="alert" className='m-0 border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[13px] text-[var(--color-accent-800)]'>
                                {errorMessage(library.loadError, "Could not load your resumes. Please reload the page.")}
                            </p>
                        )}

                        <div className='grid gap-[var(--space-3)] sm:grid-cols-2'>
                            <div>
                                <label htmlFor={titleId} className={FIELD_LABEL}>Job title</label>
                                <input id={titleId} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={120} placeholder='Backend Developer' className={INPUT} />
                            </div>
                            <div>
                                <label htmlFor={companyId} className={FIELD_LABEL}>Company</label>
                                <input id={companyId} value={company} onChange={(e) => setCompany(e.target.value)} maxLength={80} placeholder='Acme Technologies' className={INPUT} />
                            </div>
                        </div>

                        <div>
                            <label htmlFor={descriptionId} className={FIELD_LABEL}>Job description</label>
                            <textarea
                                id={descriptionId}
                                value={jobDescription}
                                onChange={(e) => setJobDescription(e.target.value)}
                                rows={11}
                                maxLength={MAX_CHARS}
                                placeholder='Paste the full job description here…'
                                className={`${INPUT} min-h-[200px] resize-y leading-[1.6]`}
                            />
                            <div className='mt-[6px] flex flex-wrap items-start justify-between gap-x-[var(--space-3)] gap-y-[var(--space-1)]'>
                                <span className={`tnum text-[12px] ${length > 0 && length < MIN_CHARS ? "text-[var(--color-accent-800)]" : "text-[var(--text-55)]"}`}>
                                    {length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
                                    {length < MIN_CHARS && ` · at least ${MIN_CHARS} needed`}
                                </span>
                                {fit && <KeywordCheck fit={fit} />}
                            </div>
                        </div>

                        {error && (
                            <p role="alert" className='m-0 border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[14px] leading-[1.6] text-[var(--color-accent-800)]'>
                                {error.message}
                                {error.needsCoins && (
                                    <>
                                        {" "}
                                        <Link to="/billing" className='font-semibold text-[var(--color-accent-700)] underline underline-offset-2'>Buy coins</Link>
                                    </>
                                )}
                            </p>
                        )}

                        {asking ? (
                            <div className='rounded-[4px] border border-[var(--color-accent-500)] border-l-[3px] border-l-[var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_7%,transparent)] p-[var(--space-3)]'>
                                <p role="alert" className='m-0 font-display text-[15px] font-semibold'>Match an unrelated resume anyway?</p>
                                <p className='m-0 mt-[var(--space-1)] text-[13px] leading-[1.6] text-[var(--text-70)]'>
                                    {fit?.detail ?? "This resume shares none of the job's skills."}
                                </p>
                                <div className='mt-[var(--space-3)] flex flex-wrap gap-[var(--space-2)]'>
                                    <button type="button" onClick={matchAnyway} className={button("primary", "sm")}>
                                        Match anyway{matchCost}
                                    </button>
                                    <button type="button" onClick={() => setAskingKey(null)} className={button("secondary", "sm")}>
                                        Choose another resume
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <button type="button" onClick={analyse} disabled={!canAnalyse} className={`${button("primary")} w-full min-h-[44px]`}>
                                {loading ? "Analysing…" : `Analyse this match${matchCost}`}
                            </button>
                        )}

                        {selectedResume && (
                            <p className='m-0 -mt-[var(--space-3)] text-[12px] text-[var(--text-55)]'>
                                Matching against <span className='text-[var(--color-text)]'>{selectedResume.label}</span>
                            </p>
                        )}

                        {history.length > 0 && (
                            <div className='border-t border-[var(--color-divider)] pt-[var(--space-4)]'>
                                <h2 className='m-0 mb-[var(--space-2)] font-display text-[15px] font-semibold'>Recent analyses</h2>
                                <ul className='m-0 list-none p-0'>
                                    {history.map((item) => (
                                        <li key={item._id}>
                                            <button
                                                type="button"
                                                onClick={() => openFromHistory(item)}
                                                aria-pressed={match?._id === item._id}
                                                className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-[var(--space-3)] border-b border-[var(--color-divider)] px-[var(--space-1)] py-[var(--space-2)] text-left text-[13px] ${
                                                    match?._id === item._id ? "bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)]" : "hover:bg-[var(--surface-55)]"
                                                }`}
                                            >
                                                <span className='min-w-0'>
                                                    <span className='block truncate'>{[item.jobTitle, item.company].filter(Boolean).join(" · ") || "Untitled job"}</span>
                                                    {item.resumeLabel && <span className='block truncate text-[11px] text-[var(--text-55)]'>{item.resumeLabel}</span>}
                                                </span>
                                                <span className='tnum shrink-0 text-[var(--text-60)]'>
                                                    {item.matchScore} · {formatDay(item.createdAt)}
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </section>

                    <section ref={resultRef} tabIndex={-1} aria-label="Match report" className='outline-none'>
                        <p role="status" className='sr-only'>{status}</p>

                        {match ? (
                            <MatchResult match={match} />
                        ) : (
                            <div className='flex min-h-[320px] flex-col items-center justify-center rounded-[4px] border border-dashed border-[color-mix(in_srgb,var(--color-text)_25%,transparent)] p-[var(--space-6)] text-center'>
                                <Target size={24} strokeWidth={1.5} className='text-[var(--color-accent-700)]' aria-hidden="true" />
                                <p className='m-0 mt-[var(--space-3)] font-display text-[19px] font-semibold'>Your match report appears here</p>
                                <p className='m-0 mt-[var(--space-1)] max-w-[40ch] text-[14px] leading-[1.7] text-[var(--text-60)]'>
                                    A score, the missing keywords, and bullet points rewritten in the job's language that you can copy
                                    straight into your resume.
                                </p>
                            </div>
                        )}
                    </section>
                </div>
            </div>
        </AppShell>
    )
}

export default JdMatch
