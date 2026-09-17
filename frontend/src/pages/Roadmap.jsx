import { AnimatePresence, motion } from "motion/react"
import { FiCheck, FiChevronDown, FiClock, FiFileText, FiSend, FiTrash2, FiX, FiZap } from 'react-icons/fi'
import { Link, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { BsRocketTakeoff } from "react-icons/bs";
import api, { errorMessage, isInsufficientCoins } from '../utils/axios'
import { costLabel, usePricing } from '../hooks/usePricing'
import { useSelector } from 'react-redux'
import RoadmapResult from '../components/roadmap/RoadmapResult'

// Most freshers target the lower bands; the list used to start at 10 LPA and default to 20.
const PACKAGE_OPTIONS = ["4 LPA", "6 LPA", "8 LPA", "10 LPA", "15 LPA", "20 LPA", "30 LPA", "40 LPA"];
const DEFAULT_PACKAGE = "8 LPA";

function Roadmap({ setUser }) {
    const navigate = useNavigate()
    const pricing = usePricing()
    const roleInputId = useId()
    const packageMenuRef = useRef(null)
    const [historyOpen, setHistoryOpen] = useState(false);
    const [roadmap, setRoadmap] = useState(null);
    const [role, setRole] = useState("");
    const [targetPackage, setTargetPackage] = useState(DEFAULT_PACKAGE);
    const [packageOpen, setPackageOpen] = useState(false);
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

    /** Escape, or a click anywhere outside it, closes the package list. */
    useEffect(() => {
        if (!packageOpen) return

        const onKeyDown = (event) => {
            if (event.key === "Escape") setPackageOpen(false)
        }

        const onPointerDown = (event) => {
            if (!packageMenuRef.current?.contains(event.target)) setPackageOpen(false)
        }

        document.addEventListener("keydown", onKeyDown)
        document.addEventListener("mousedown", onPointerDown)

        return () => {
            document.removeEventListener("keydown", onKeyDown)
            document.removeEventListener("mousedown", onPointerDown)
        }
    }, [packageOpen])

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

    /** The input bar is a form, so Enter in the role field generates too. */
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

    return (
        <div className='min-h-screen bg-white text-[#0A0A0A] flex flex-col'>
            <motion.nav
                initial={{ y: -60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className='sticky top-0 z-20 border-b border-black/8 bg-white/80 backdrop-blur-xl'>
                <div className='mx-auto flex h-12 max-w-7xl items-center justify-between px-3 sm:px-5'>
                    <button type="button" onClick={() => navigate("/dashboard")}
                        className='flex items-center gap-1.5'>
                        <span className='text-sm font-extrabold sm:text-base text-[#0A0A0A]'>FresherAI</span>
                        <span className='hidden rounded bg-black/5 px-1.5 py-0.5 text-[10px] text-black/50 sm:block'>Roadmap Builder</span>
                    </button>

                    <button type="button" onClick={() => setHistoryOpen(!historyOpen)} className='flex h-8 items-center justify-center gap-1  rounded-lg border border-black/15 text-black/60 transition px-2 hover:border-[#0A0A0A] hover:text-[#0A0A0A] text-[10px]'>
                        <FiClock aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">History</span>
                    </button>

                </div>

            </motion.nav>

            <main className='flex-1 overflow-y-auto pb-28 sm:pb-32 pt-16 sm:pt-20'>
                <div className='max-w-3xl mx-auto px-3 sm:px-4 pt-5 sm:pt-6'>
                    <AnimatePresence mode='wait'>
                        {!roadmap ? (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.97 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.97 }}
                                transition={{ duration: 0.4 }}
                                className='flex flex-col items-center justify-center min-h-[60vh] text-center px-2 sm:px-4'>
                                <div className='text-4xl sm:text-5xl mb-4 sm:mb-5'>
                                    <BsRocketTakeoff className='text-gray-700' aria-hidden="true" />
                                </div>

                                <h3 className='text-xl sm:text-2xl font-bold text-[#0A0A0A] mb-2'>AI Roadmap Generator</h3>

                                <p className='text-black/45 text-sm max-w-xs sm:max-w-md mb-1'> Generate a personalised roadmap for your dream job.</p>

                                <p className='text-black/35 text-xs sm:text-sm max-w-xs sm:max-w-md'>
                                    Choose a role and let AI build a complete learning path.
                                </p>


                                <div className='mt-6 sm:mt-8 grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-xs sm:max-w-sm'>
                                    {
                                        ["Frontend Dev", "Backend Eng", "ML Engineer"].map((r) => (
                                            <motion.button
                                                key={r}
                                                type="button"
                                                onClick={() => setRole(r)}
                                                whileHover={{ y: -2 }}
                                                whileTap={{ scale: 0.97 }}
                                                className='relative overflow-hidden text-xs py-2 sm:py-2.5 px-2 sm:px-3 rounded-xl bg-[#000000]/90 backdrop-blur-2xl border border-white/10 text-white/55 hover:text-white hover:border-white/25 shadow-[0_4px_14px_rgba(0,0,0,0.18)] transition-all'>
                                                <span className='absolute inset-0 bg-gradient-to-br from-white/[0.07] via-transparent to-transparent pointer-events-none' />
                                                <span className='relative'>{r}</span>

                                            </motion.button>
                                        ))
                                    }
                                </div>

                            </motion.div>
                        ) : (
                            <RoadmapResult
                                roadmap={roadmap}
                                onClear={() => setRoadmap(null)}
                            />
                        )}


                    </AnimatePresence>
                </div>

            </main>

            <div className='fixed bottom-0 left-0 right-0 z-30 pb-3 sm:pb-4 pt-3 px-3 sm:px-4 bg-gradient-to-t from-white via-white/95 to-transparent'>
                <div className='max-w-3xl mx-auto'>
                    {/* Above the input whether or not a roadmap is on screen: it used to
                        live inside the empty state, so a failed regeneration was silent. */}
                    {error && (
                        <p role="alert" className='mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>
                            {error}
                            {needsCoins && (
                                <> <Link to="/billing" className='font-semibold underline underline-offset-2'>Buy coins</Link></>
                            )}
                        </p>
                    )}
                    <motion.form
                        onSubmit={handleSubmit}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                        className='relative overflow-visible flex items-center gap-1.5 sm:gap-2 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl bg-[#000000]/90 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.25)]'>

                        <label htmlFor={roleInputId} className='sr-only'>Target role</label>
                        <input
                            id={roleInputId}
                            type='text'
                            placeholder='Backend Developer'
                            onChange={(e) => setRole(e.target.value)}
                            value={role}
                            maxLength={120}
                            enterKeyHint='go'
                            className='relative flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder-white/30 outline-none px-2 py-1.5' />

                        <div ref={packageMenuRef} className='relative'>
                            <motion.button
                                type='button'
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.97 }}
                                onClick={() => setPackageOpen(!packageOpen)}
                                aria-expanded={packageOpen}
                                aria-haspopup="true"
                                aria-label={`Target package: ${targetPackage}`}
                                className='relative flex items-center gap-1 text-xs px-2.5 py-2 rounded-xl border border-white/10 text-white/60 hover:text-white/90 hover:border-white/20 transition-all whitespace-nowrap bg-white/5'>
                                {targetPackage}
                                <FiChevronDown size={11} aria-hidden="true" className={`transition-transform ${packageOpen ? "rotate-180" : ""}`} />


                            </motion.button>

                            <AnimatePresence>
                                {packageOpen && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 6, scale: 0.97 }}
                                        transition={{ duration: 0.15 }}
                                        className='absolute bottom-full mb-4 right-0 w-28 rounded-xl overflow-hidden border border-white/10 bg-[#0A0A0A] shadow-[0_8px_24px_rgba(0,0,0,0.35)] z-10 '>
                                        {
                                            PACKAGE_OPTIONS.map((pkg) => (
                                                <button key={pkg}
                                                    type="button"
                                                    aria-pressed={pkg === targetPackage}
                                                    onClick={() => {
                                                        setTargetPackage(pkg);
                                                        setPackageOpen(false)
                                                    }}
                                                    className={`w-full text-left text-xs px-3 py-2 transition-colors ${pkg === targetPackage
                                                        ? "bg-white/10 text-white"
                                                        : "text-white/55 hover:bg-white/5 hover:text-white/90"
                                                        }`}>
                                                    {pkg}

                                                </button>
                                            ))
                                        }

                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        <motion.button
                            whileHover={hasResume ? { scale: 1.03 } : undefined}
                            whileTap={hasResume ? { scale: 0.97 } : undefined}
                            type='button'
                            disabled={!hasResume}
                            aria-pressed={personalise}
                            title={hasResume ? "Tailor the roadmap to your analysed resume" : "Analyse your resume in the Resume Scorer first"}
                            onClick={() => setUseResume(!useResume)}
                            className={`flex items-center text-xs gap-1 px-2 py-2 rounded-xl disabled:cursor-not-allowed disabled:opacity-40 ${personalise
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-white/5 text-white/60"
                                }`}>
                            {personalise ? (
                                <>
                                    <FiCheck size={12} aria-hidden="true" />
                                    Added
                                </>
                            ) : (
                                <>
                                    <FiFileText size={12} aria-hidden="true" />
                                    Resume
                                </>
                            )}

                        </motion.button>

                        <motion.button
                            type='submit'
                            whileHover={{ scale: 1.03 }}
                            whileTap={{ scale: 0.97 }}
                            disabled={loading || !role.trim()}
                            className='relative flex items-center gap-1.5 text-xs px-3 sm:px-4 py-2 rounded-xl font-semibold text-[#0A0A0A] bg-white hover:bg-white/90 shadow-[0_2px_10px_rgba(255,255,255,0.12)] transition-all disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap'>
                            {loading ? (
                                <>
                                    <motion.span
                                        animate={{ rotate: 360 }}
                                        transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                                        className="inline-block"
                                    >
                                        <FiZap size={12} aria-hidden="true" />
                                    </motion.span>
                                    <span className="hidden sm:inline">Generating…</span>
                                </>
                            ) : (
                                <>
                                    <FiSend size={12} aria-hidden="true" />
                                    <span className="sr-only sm:not-sr-only">Generate{costLabel(pricing["roadmap-generate"]?.coins)}</span>
                                </>
                            )}

                        </motion.button>


                    </motion.form>

                </div>
            </div>

            <AnimatePresence>
                {
                    historyOpen && (
                        <>
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={() => setHistoryOpen(false)}
                                className='fixed inset-0 z-40 bg-black/20 backdrop-blur-sm' />

                            <motion.aside
                                initial={{ x: 320 }}
                                animate={{ x: 0 }}
                                exit={{ x: 320 }}
                                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                                className='fixed right-0 top-0 bottom-0 z-50 w-[280px] sm:w-[300px] max-w-[85vw] bg-white border-l border-black/8 flex flex-col overflow-y-auto shadow-[0_0_40px_rgba(0,0,0,0.1)]'>
                                <div className='flex items-center justify-between px-4 py-3 sm:py-4 border-b border-black/8 sticky top-0 bg-white/90 backdrop-blur-xl'>
                                    <span className='text-sm font-semibold text-[#0A0A0A]'>Previous Roadmaps</span>
                                    <button type="button" onClick={() => setHistoryOpen(false)} aria-label="Close history" title="Close" className='text-black/35 hover:text-[#0A0A0A] transition-colors'><FiX size={16} aria-hidden="true" /></button>
                                </div>

                                <div className='p-3'>
                                    {historyLoading ? (
                                        <p className="text-xs text-black/35 text-center py-6">Loading…</p>
                                    ) : history.length === 0 ? (
                                        <p className="text-xs text-black/35 text-center py-6">No roadmaps yet.</p>
                                    ) : (
                                        <ul className='flex flex-col gap-2'>
                                            {history.map((h) => (
                                                <li key={h._id} className='relative overflow-hidden rounded-xl bg-[#000]/90 border border-white/10'>
                                                    <button type="button" onClick={() => {
                                                        getRoadmapById(h._id);
                                                        setHistoryOpen(false)
                                                    }} className='block w-full text-left p-4 pr-12'>
                                                        <span className='block text-white font-semibold'>{h.title}</span>
                                                        {h.role && (
                                                            <span className='mt-0.5 block text-xs text-white/50'>
                                                                {h.role}{h.useResume ? " · Personalised" : ""}
                                                            </span>
                                                        )}
                                                        <span className='flex justify-between items-center my-1'>
                                                            <span className='text-violet-400 text-xs'>{h.targetPackage}</span>
                                                            <span className='text-xs text-white/40'>{h.duration}</span>
                                                        </span>
                                                        <span className='block text-xs text-white/30 mt-1'>
                                                            {new Date(h.createdAt).toLocaleDateString()}
                                                        </span>
                                                    </button>

                                                    {pendingDelete === h._id ? (
                                                        <div className='flex items-center gap-2 border-t border-white/10 px-4 py-2'>
                                                            <span className='mr-auto text-xs text-white/60'>Delete this roadmap?</span>
                                                            <button type="button" onClick={() => setPendingDelete(null)}
                                                                className='text-xs text-white/60 hover:text-white'>
                                                                Cancel
                                                            </button>
                                                            <button type="button" onClick={() => deleteRoadmap(h._id)}
                                                                disabled={deleting === h._id}
                                                                className='rounded-md bg-red-500/90 px-2 py-1 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50'>
                                                                {deleting === h._id ? "Deleting…" : "Delete"}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button type="button" onClick={() => setPendingDelete(h._id)}
                                                            aria-label={`Delete roadmap: ${h.title}`} title="Delete"
                                                            className='absolute right-3 top-3 rounded-md p-1.5 text-white/40 transition-colors hover:bg-white/10 hover:text-red-300'>
                                                            <FiTrash2 size={14} aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>


                            </motion.aside>

                        </>
                    )
                }
            </AnimatePresence>




        </div>
    )
}

export default Roadmap
