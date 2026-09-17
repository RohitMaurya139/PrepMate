import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FiAlertTriangle, FiCheckCircle, FiInfo, FiTarget } from 'react-icons/fi'
import MatchResult from '../components/jdMatch/MatchResult'
import ResumePicker from '../components/resumeLibrary/ResumePicker'
import { describeFit, selectedResumeId } from '../components/resumeLibrary/libraryFormat'
import { useResumeLibrary } from '../components/resumeLibrary/useResumeLibrary'
import { getJobMatches, matchJobDescription, previewJobMatch } from '../apis/career.api'
import { costLabel, usePricing } from '../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../utils/axios'

/** Mirrors the resume service's validation. */
const MIN_CHARS = 200
const MAX_CHARS = 15000

/** How long typing must pause before the free keyword check runs. */
const PREVIEW_DELAY_MS = 800

const FIELD = 'w-full rounded-xl border-2 border-black/15 bg-white px-3 py-2 text-sm text-[#0A0A0A] outline-none transition focus:border-black/50 placeholder-black/30'

const FIT_STYLES = {
    warning: { box: "border-amber-300 bg-amber-50 text-amber-900", Icon: FiAlertTriangle },
    caution: { box: "border-black/10 bg-[#F8F9FA] text-black/70", Icon: FiInfo },
    ok: { box: "border-green-200 bg-green-50 text-green-800", Icon: FiCheckCircle },
}

const formatDate = (value) => new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short" })

function FitNotice({ fit }) {
    const { box, Icon } = FIT_STYLES[fit.tone]

    return (
        <div className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${box}`}>
            <Icon className='mt-0.5 shrink-0' aria-hidden="true" />
            <div>
                <p className='font-semibold'>{fit.title}</p>
                <p className='mt-0.5 leading-5'>{fit.detail}</p>
            </div>
        </div>
    )
}

function JdMatch({ setUser }) {
    const navigate = useNavigate()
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

    return (
        <div className='min-h-screen bg-white text-[#0A0A0A]'>
            <nav className='sticky top-0 z-20 border-b border-black/8 bg-white/80 backdrop-blur-xl'>
                <div className='mx-auto flex h-12 max-w-7xl items-center px-3 sm:px-5'>
                    <button type="button" onClick={() => navigate("/dashboard")} className='flex items-center gap-1.5'>
                        <span className='text-sm font-extrabold sm:text-base'>FresherAI</span>
                        <span className='hidden rounded bg-black/5 px-1.5 py-0.5 text-[10px] text-black/50 sm:block'>JD Match</span>
                    </button>
                </div>
            </nav>

            <main className='mx-auto grid max-w-6xl gap-5 px-3 py-6 sm:px-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'>
                <section className='space-y-4'>
                    <div>
                        <p className='text-[10px] font-semibold uppercase tracking-widest text-black/40'>JD Match</p>
                        <h1 className='mt-1 flex items-center gap-2 text-xl font-bold sm:text-2xl'>
                            <FiTarget aria-hidden="true" /> Match your resume to a job
                        </h1>
                        <p className='mt-1 text-xs leading-5 text-black/50'>
                            Pick one of your resumes and paste a job description to see how well it fits, which keywords
                            are missing, and bullet points rewritten in the job's language.
                        </p>
                    </div>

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
                        <p role="alert" className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>
                            {errorMessage(library.loadError, "Could not load your resumes. Please reload the page.")}
                        </p>
                    )}

                    <div className='grid gap-3 sm:grid-cols-2'>
                        <div className='flex flex-col gap-1'>
                            <label htmlFor={titleId} className='text-[10px] font-semibold uppercase tracking-wider text-black/70'>Job title <span className='font-normal normal-case text-black/40'>(optional)</span></label>
                            <input id={titleId} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={120} placeholder='Backend Developer' className={FIELD} />
                        </div>
                        <div className='flex flex-col gap-1'>
                            <label htmlFor={companyId} className='text-[10px] font-semibold uppercase tracking-wider text-black/70'>Company <span className='font-normal normal-case text-black/40'>(optional)</span></label>
                            <input id={companyId} value={company} onChange={(e) => setCompany(e.target.value)} maxLength={80} placeholder='Acme Technologies' className={FIELD} />
                        </div>
                    </div>

                    <div className='flex flex-col gap-1'>
                        <label htmlFor={descriptionId} className='text-[10px] font-semibold uppercase tracking-wider text-black/70'>Job description</label>
                        <textarea id={descriptionId} value={jobDescription} onChange={(e) => setJobDescription(e.target.value)}
                            rows={12} maxLength={MAX_CHARS} placeholder='Paste the full job description here...'
                            className={`${FIELD} resize-y leading-5`} />
                        <p className={`text-[10px] ${length > 0 && length < MIN_CHARS ? "text-amber-700" : "text-black/40"}`}>
                            {length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
                            {length < MIN_CHARS && ` · at least ${MIN_CHARS} needed`}
                        </p>
                    </div>

                    {fit && <FitNotice fit={fit} />}

                    {error && (
                        <p role="alert" className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>
                            {error.message}
                            {error.needsCoins && <> <Link to="/billing" className='font-semibold underline'>Buy coins</Link></>}
                        </p>
                    )}

                    {selectedResume && (
                        <p className='text-[11px] text-black/55'>
                            Matching against: <span className='font-semibold text-[#0A0A0A]'>{selectedResume.label}</span>
                        </p>
                    )}

                    {asking ? (
                        <div className='rounded-xl border border-amber-300 bg-amber-50 p-3'>
                            <p role="alert" className='text-xs font-semibold text-amber-900'>Match an unrelated resume anyway?</p>
                            <div className='mt-2 flex flex-wrap gap-2'>
                                <button type="button" onClick={matchAnyway}
                                    className='rounded-lg bg-black px-3 py-1.5 text-xs font-semibold text-white'>
                                    Match anyway{matchCost}
                                </button>
                                <button type="button" onClick={() => setAskingKey(null)}
                                    className='rounded-lg border border-black/15 bg-white px-3 py-1.5 text-xs text-black/70'>
                                    Choose another resume
                                </button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" onClick={analyse} disabled={!canAnalyse}
                            className='h-11 w-full rounded-xl bg-black text-sm font-semibold text-white transition hover:bg-[#1a1a1a] disabled:cursor-not-allowed disabled:opacity-40'>
                            {loading ? "Analyzing…" : `Analyze Match${matchCost}`}
                        </button>
                    )}

                    {history.length > 0 && (
                        <div>
                            <h2 className='mb-2 text-xs font-semibold text-black/60'>Recent analyses</h2>
                            <ul className='space-y-1.5'>
                                {history.map((item) => (
                                    <li key={item._id}>
                                        <button type="button" onClick={() => openFromHistory(item)}
                                            aria-pressed={match?._id === item._id}
                                            className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-xs transition ${match?._id === item._id ? "border-black bg-black/[0.03]" : "border-black/10 hover:border-black/30"}`}>
                                            <span className='min-w-0'>
                                                <span className='block truncate'>{[item.jobTitle, item.company].filter(Boolean).join(" · ") || "Untitled job"}</span>
                                                {item.resumeLabel && <span className='block truncate text-[10px] text-black/45'>{item.resumeLabel}</span>}
                                            </span>
                                            <span className='shrink-0 text-black/50'>{item.matchScore}/100 · {formatDate(item.createdAt)}</span>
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
                        <div className='flex h-full min-h-60 flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-[#F8F9FA] p-6 text-center'>
                            <FiTarget size={28} className='text-black/25' aria-hidden="true" />
                            <p className='mt-3 text-sm font-semibold'>Your match report appears here</p>
                            <p className='mt-1 max-w-xs text-xs text-black/45'>
                                Scores, missing keywords and tailored bullet points you can copy straight into your resume.
                            </p>
                        </div>
                    )}
                </section>
            </main>
        </div>
    )
}

export default JdMatch
