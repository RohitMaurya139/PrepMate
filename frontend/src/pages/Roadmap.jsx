import { Link } from 'react-router-dom'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Route, Trash2 } from 'lucide-react'
import api, { errorMessage, isInsufficientCoins } from '../utils/axios'
import { costLabel, usePricing } from '../hooks/usePricing'
import { useSelector } from 'react-redux'
import AppShell from '../components/AppShell'
import { button, FIELD_LABEL, INPUT } from '../components/controls'
import { formatDay } from '../components/scorer/reportView'
import RoadmapResult from '../components/roadmap/RoadmapResult'

// Most freshers target the lower bands; the list used to start at 10 LPA and default to 20.
const PACKAGE_OPTIONS = ["4 LPA", "6 LPA", "8 LPA", "10 LPA", "15 LPA", "20 LPA", "30 LPA", "40 LPA"];
const DEFAULT_PACKAGE = "8 LPA";

const ROLE_SHORTCUTS = ["Frontend Dev", "Backend Eng", "ML Engineer"];

/** The design system's themed switch, as on the interview setup; disabled here without a resume. */
function Switch({ checked, onChange, disabled, labelledBy, describedBy }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={labelledBy}
            aria-describedby={describedBy}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`relative h-[26px] w-[46px] shrink-0 cursor-pointer rounded-[13px] border after:absolute after:inset-x-0 after:-inset-y-[10px] after:content-[''] disabled:cursor-not-allowed disabled:opacity-45 ${
                checked
                    ? "border-[var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_16%,transparent)]"
                    : "border-[var(--color-divider)] bg-transparent"
            }`}
        >
            <span
                className={`absolute top-[3px] h-[18px] w-[18px] rounded-full transition-[left] duration-150 ease-out ${
                    checked ? "left-[23px] bg-[var(--color-accent)]" : "left-[3px] bg-[color-mix(in_srgb,var(--color-text)_35%,transparent)]"
                }`}
            />
        </button>
    )
}

function Roadmap({ user, setUser, onSignOut }) {
    const pricing = usePricing()
    const roleInputId = useId()
    const packageId = useId()
    const resumeLabelId = useId()
    const resumeHintId = useId()
    const roleInputRef = useRef(null)
    const historyRef = useRef(null)
    const [roadmap, setRoadmap] = useState(null);
    const [role, setRole] = useState("");
    const [targetPackage, setTargetPackage] = useState(DEFAULT_PACKAGE);
    const [useResume, setUseResume] = useState(false);
    const [loading, setLoading] = useState(false);
    const [historyLoading, setHistoryLoading] = useState(true);
    const [history, setHistory] = useState([]);
    const [error, setError] = useState("");
    const [needsCoins, setNeedsCoins] = useState(false);
    // The roadmap waiting for a delete confirmation, and the one being deleted.
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(null);

    const { resume } = useSelector((state) => state.resume)

    // Personalising needs an analysed resume. Without one the toggle used to
    // switch on anyway, and generating then failed with a confusing 400.
    const hasResume = Boolean(resume)
    const personalise = useResume && hasResume

    const generateCost = costLabel(pricing["roadmap-generate"]?.coins)


    /** Load the history once on mount. Mirrors the pattern used on Dashboard. */
    useEffect(() => {
        let cancelled = false

        const load = async () => {
            try {
                const response = await api.get("/api/roadmap/all")
                if (!cancelled) setHistory(response.data?.data ?? [])
            } catch (historyError) {
                console.error(historyError)
                if (!cancelled) setHistory([])
            } finally {
                if (!cancelled) setHistoryLoading(false)
            }
        }

        load()

        return () => { cancelled = true }
    }, [])

    /** Re-read the history after generating a new roadmap. */
    const refreshRoadmaps = useCallback(async () => {
        setHistoryLoading(true)

        try {
            const response = await api.get("/api/roadmap/all")
            setHistory(response.data?.data ?? [])
        } catch (historyError) {
            console.error(historyError)
        } finally {
            setHistoryLoading(false)
        }
    }, [])

    const getRoadmapById = async (id) => {
        try {
            const response = await api.get(`/api/roadmap/${id}`)
            setRoadmap(response.data?.data ?? null)
        } catch (loadError) {
            setError(errorMessage(loadError, "Could not open that roadmap."))
        }
    }


    const handleGenerate = async () => {
        if (!role.trim() || loading) return;

        setLoading(true);
        setError("");
        setNeedsCoins(false);

        // The roadmap service charges the coins itself, refunds them if
        // generation fails, and returns the new balance.
        try {
            const response = await api.post("/api/roadmap/generate", {
                role: role.trim(),
                targetPackage,
                useResume: personalise,
                ...(personalise ? { resume } : {}),
            })

            if (typeof response.data?.interviewCoin === "number") {
                setUser((prev) => ({ ...prev, interviewCoin: response.data.interviewCoin }))
            }

            setRoadmap(response.data.data)
            refreshRoadmaps()
        } catch (generateError) {
            setError(errorMessage(generateError, "Could not generate your roadmap. Please try again."));
            setNeedsCoins(isInsufficientCoins(generateError));
        } finally {
            setLoading(false)
        }
    }

    /** The generator is a form, so Enter in the role field generates too. */
    const handleSubmit = (event) => {
        event.preventDefault()
        handleGenerate()
    }

    const deleteRoadmap = async (id) => {
        setDeleting(id)
        setError("")

        try {
            await api.delete(`/api/roadmap/${id}`)
            setHistory((previous) => previous.filter((item) => item._id !== id))
            setRoadmap((current) => (current?._id === id ? null : current))
        } catch (deleteError) {
            setError(errorMessage(deleteError, "Could not delete that roadmap."))
        } finally {
            setDeleting(null)
            setPendingDelete(null)
        }
    }

    /** "Generate another" leads to the generator's role field rather than generating blind. */
    const focusGenerator = () => {
        roleInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
        roleInputRef.current?.focus({ preventScroll: true })
    }

    const showHistory = () => historyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })

    /** A shortcut fills the role and hands focus to the generator, where the price is shown. */
    const chooseRole = (name) => {
        setRole(name)
        roleInputRef.current?.focus()
    }

    return (
        <AppShell user={user} onSignOut={onSignOut ?? (() => setUser(null))}>
            <div className='max-w-[1340px] px-[var(--space-3)] py-[var(--space-6)] md:p-[var(--space-8)]'>
                <div className='grid items-start gap-[var(--space-8)] lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]'>
                    <div className='min-w-0'>
                        {roadmap ? (
                            <RoadmapResult
                                roadmap={roadmap}
                                onGenerateAnother={focusGenerator}
                                onHistory={showHistory}
                                generateCost={generateCost}
                            />
                        ) : (
                            <div>
                                <header className='border-b border-[var(--color-divider)] pb-[var(--space-4)]'>
                                    <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>Learning roadmap</p>
                                    <h1 className='m-0 mb-[var(--space-2)] font-display text-[28px] font-normal leading-[1.1] tracking-[-0.02em] md:text-[34px]'>
                                        A study plan for the job you want
                                    </h1>
                                </header>

                                <div className='mt-[var(--space-6)] flex min-h-[320px] flex-col items-center justify-center rounded-[4px] border border-dashed border-[color-mix(in_srgb,var(--color-text)_25%,transparent)] p-[var(--space-6)] text-center'>
                                    <Route size={24} strokeWidth={1.5} className='text-[var(--color-accent-700)]' aria-hidden="true" />
                                    <p className='m-0 mt-[var(--space-3)] font-display text-[19px] font-semibold'>Name a role and a package</p>
                                    <p className='m-0 mt-[var(--space-1)] max-w-[46ch] text-[14px] leading-[1.7] text-[var(--text-60)]'>
                                        The generator builds a module-by-module path to that role, each module with a tutorial and its
                                        documentation. Switch on your resume and it skips what you already know.
                                    </p>
                                    <div className='mt-[var(--space-5)] flex flex-wrap justify-center gap-[var(--space-2)]'>
                                        {ROLE_SHORTCUTS.map((name) => (
                                            <button key={name} type="button" onClick={() => chooseRole(name)} className={button("secondary", "sm")}>
                                                {name}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <aside className='flex min-w-0 flex-col gap-[var(--space-6)] lg:sticky lg:top-[var(--space-6)]'>
                        <form onSubmit={handleSubmit} className='rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]'>
                            <h2 className='m-0 mb-[var(--space-3)] font-display text-[15px] font-semibold'>{roadmap ? "Generate another" : "Generate a roadmap"}</h2>

                            <label htmlFor={roleInputId} className={FIELD_LABEL}>Target role</label>
                            <input
                                ref={roleInputRef}
                                id={roleInputId}
                                type='text'
                                placeholder='Backend Developer'
                                onChange={(e) => setRole(e.target.value)}
                                value={role}
                                maxLength={120}
                                enterKeyHint='go'
                                className={INPUT}
                            />

                            <label htmlFor={packageId} className={`${FIELD_LABEL} mt-[var(--space-3)]`}>Target package</label>
                            <select id={packageId} value={targetPackage} onChange={(e) => setTargetPackage(e.target.value)} className={`${INPUT} cursor-pointer`}>
                                {PACKAGE_OPTIONS.map((pkg) => (
                                    <option key={pkg} value={pkg}>{pkg}</option>
                                ))}
                            </select>

                            <div className='my-[var(--space-4)] flex items-center justify-between gap-[var(--space-3)] border-y border-[var(--color-divider)] py-[var(--space-3)]'>
                                <div className='min-w-0'>
                                    <p id={resumeLabelId} className='m-0 text-[14px]'>Use my resume</p>
                                    <p id={resumeHintId} className='m-0 mt-[2px] text-[12px] leading-[1.5] text-[var(--text-55)]'>
                                        {hasResume ? "Skips what your analysed resume already shows." : "Analyse a resume in the Resume scorer first."}
                                    </p>
                                </div>
                                <Switch
                                    checked={personalise}
                                    onChange={setUseResume}
                                    disabled={!hasResume}
                                    labelledBy={resumeLabelId}
                                    describedBy={resumeHintId}
                                />
                            </div>

                            {/* Above the button whether or not a roadmap is on screen: it once lived
                                inside the empty state, so a failed regeneration was silent. */}
                            {error && (
                                <p role="alert" className='m-0 mb-[var(--space-3)] border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[13px] leading-[1.6] text-[var(--color-accent-800)]'>
                                    {error}
                                    {needsCoins && (
                                        <> <Link to="/billing" className='font-semibold text-[var(--color-accent-700)] underline underline-offset-2'>Buy coins</Link></>
                                    )}
                                </p>
                            )}

                            <button type='submit' disabled={loading || !role.trim()} className={`${button("primary")} w-full min-h-[44px]`}>
                                {loading ? "Generating…" : `Generate${generateCost}`}
                            </button>
                            <p role="status" className='sr-only'>{loading ? "Generating your roadmap" : ""}</p>
                        </form>

                        <section ref={historyRef} aria-labelledby={`${packageId}-history`} className='scroll-mt-[var(--space-6)]'>
                            <h2 id={`${packageId}-history`} className='m-0 mb-[var(--space-2)] font-display text-[15px] font-semibold'>Earlier roadmaps</h2>

                            {historyLoading && history.length === 0 ? (
                                <div className='border-t border-[var(--color-divider)] py-[var(--space-3)]'>
                                    <div className='skeleton h-[14px] w-[70%]' />
                                    <div className='skeleton mt-[6px] h-[11px] w-[40%]' />
                                </div>
                            ) : history.length === 0 ? (
                                <p className='m-0 border-t border-[var(--color-divider)] pt-[var(--space-3)] text-[13px] text-[var(--text-60)]'>No roadmaps yet.</p>
                            ) : (
                                <ul className='m-0 list-none border-t border-[var(--color-divider)] p-0'>
                                    {history.map((h) => {
                                        const current = roadmap?._id === h._id

                                        return (
                                            <li key={h._id} className='border-b border-[var(--color-divider)]'>
                                                <div className='flex items-start gap-[var(--space-1)]'>
                                                    <button
                                                        type="button"
                                                        onClick={() => getRoadmapById(h._id)}
                                                        aria-current={current ? "true" : undefined}
                                                        className={`min-h-[44px] min-w-0 flex-1 cursor-pointer px-[var(--space-1)] py-[var(--space-2)] text-left ${
                                                            current ? "bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)] shadow-[inset_2px_0_0_var(--color-accent)]" : "hover:bg-[var(--surface-55)]"
                                                        }`}
                                                    >
                                                        <span className='block truncate text-[14px]'>
                                                            {h.role || h.title}, {h.targetPackage}
                                                        </span>
                                                        <span className='tnum block text-[12px] text-[var(--text-55)]'>
                                                            {[h.duration, formatDay(h.createdAt), h.useResume ? "from resume" : ""].filter(Boolean).join(" · ")}
                                                        </span>
                                                    </button>

                                                    {pendingDelete !== h._id && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setPendingDelete(h._id)}
                                                            aria-label={`Delete roadmap: ${h.title}`}
                                                            title="Delete"
                                                            className='grid h-[44px] w-[36px] shrink-0 cursor-pointer place-items-center rounded-[4px] text-[var(--text-55)] hover:bg-[color-mix(in_srgb,var(--color-accent-800)_10%,transparent)] hover:text-[var(--color-accent-800)]'
                                                        >
                                                            <Trash2 size={14} strokeWidth={1.6} aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </div>

                                                {pendingDelete === h._id && (
                                                    <div className='flex flex-wrap items-center gap-[var(--space-2)] px-[var(--space-1)] pb-[var(--space-2)]'>
                                                        <span className='mr-auto text-[13px] text-[var(--text-70)]'>Delete this roadmap?</span>
                                                        <button type="button" onClick={() => setPendingDelete(null)} className={button("secondary", "xs")}>
                                                            Cancel
                                                        </button>
                                                        <button type="button" onClick={() => deleteRoadmap(h._id)} disabled={deleting === h._id} className={button("danger", "xs")}>
                                                            {deleting === h._id ? "Deleting…" : "Delete"}
                                                        </button>
                                                    </div>
                                                )}
                                            </li>
                                        )
                                    })}
                                </ul>
                            )}
                        </section>
                    </aside>
                </div>
            </div>
        </AppShell>
    )
}

export default Roadmap
