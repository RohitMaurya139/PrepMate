import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from "motion/react"
import { useDispatch, useSelector } from 'react-redux'
import { FiStar } from 'react-icons/fi'
import { getLibraryResume } from '../apis/resume.api'
import ResumeSwitcher from '../components/resumeLibrary/ResumeSwitcher'
import { MAX_RESUMES, selectedResumeId } from '../components/resumeLibrary/libraryFormat'
import { useResumeLibrary } from '../components/resumeLibrary/useResumeLibrary'
import ScorerReport from '../components/scorer/ScorerReport'
import UnscoredResume from '../components/scorer/UnscoredResume'
import UploadPanel from '../components/scorer/UploadPanel'
import { setResume } from '../redux/resumeSlice'
import { errorMessage } from '../utils/axios'

const CHIP = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 text-sm'

const Navbar = ({ label }) => {
    const navigate = useNavigate()
    return (
        <motion.nav
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className='fixed inset-x-0 top-0 z-20 border-b border-black/8 bg-white/80 backdrop-blur-xl'>
            <div className='mx-auto flex h-12 max-w-7xl items-center justify-start px-3 sm:px-5'>
                <button type="button" onClick={() => navigate("/dashboard")}
                    className='flex cursor-pointer items-center gap-1.5'>
                    <span className='text-sm font-extrabold sm:text-base text-[#0A0A0A]'>FresherAI</span>
                    <span className='hidden rounded bg-black/5 px-1.5 py-0.5 text-[10px] text-black/50 sm:block'>{label}</span>
                </button>
            </div>
        </motion.nav>
    )
}

/**
 * The resume scorer: every resume in the library, the marking-scheme report
 * for the selected one (or the offer to score it), and the upload form. The
 * service charges analyses itself (refunding failures), reuses a saved report
 * for identical text, and returns the new balance.
 */
function Scorer({ setUser }) {
    const dispatch = useDispatch()
    const library = useResumeLibrary()
    const { resume: defaultResume } = useSelector((state) => state.resume)

    const [chosenId, setChosenId] = useState(null)
    const [replacing, setReplacing] = useState(false)
    const [notice, setNotice] = useState("")
    const [detail, setDetail] = useState({ id: null, data: null, error: null })
    const [switching, setSwitching] = useState(false)
    const [actionError, setActionError] = useState("")

    const selectedId = selectedResumeId(library.items, chosenId)
    const selectedItem = library.items.find((item) => item._id === selectedId) ?? null
    const unscored = selectedItem?.analysed === false
    const usesStore = Boolean(selectedItem) && defaultResume?._id === selectedId
    const needsDetail = Boolean(selectedItem) && !unscored && !usesStore
    const canUploadAnother = library.items.length < MAX_RESUMES

    // The default resume is already in the store; any other one is fetched when selected.
    useEffect(() => {
        if (!needsDetail) return undefined

        let cancelled = false

        getLibraryResume(selectedId)
            .then((response) => { if (!cancelled) setDetail({ id: selectedId, data: response?.data ?? null, error: null }) })
            .catch((loadError) => { if (!cancelled) setDetail({ id: selectedId, data: null, error: loadError }) })

        return () => { cancelled = true }
    }, [needsDetail, selectedId])

    const selectedResume = usesStore ? defaultResume : detail.id === selectedId ? detail.data : null
    const detailError = !usesStore && detail.id === selectedId ? detail.error : null

    const applyBalance = (interviewCoin) => {
        if (typeof interviewCoin === "number") setUser((prev) => ({ ...prev, interviewCoin }))
    }

    const refreshList = () => library.reload().catch(() => null)

    const select = (id) => {
        setChosenId(id)
        setNotice("")
        setActionError("")
    }

    const startReplacing = () => {
        setNotice("")
        setReplacing(true)
    }

    // UploadPanel has already put the uploaded resume, now the default, in the store.
    const finishUpload = (result) => {
        setReplacing(false)
        setNotice(result?.reused ? result.message ?? "" : "")
        if (result?.data?._id) setChosenId(result.data._id)
        refreshList()
    }

    // After the free re-score: keep the stored default current, or show the new report directly.
    const showRescored = (result) => {
        const rescored = result?.data

        if (!rescored?._id) return

        if (rescored._id === defaultResume?._id) dispatch(setResume(rescored))
        else setDetail({ id: rescored._id, data: rescored, error: null })

        refreshList()
    }

    const scoreSelected = async (targetRole) => {
        const response = await library.analyse(selectedId, { targetRole })

        applyBalance(response?.interviewCoin)
        setNotice(response?.reused ? response.message ?? "" : "")

        // A resume that became the default is shown from the store; any other from here.
        if (response?.data && !response.data.isDefault) setDetail({ id: selectedId, data: response.data, error: null })
    }

    const makeSelectedDefault = async () => {
        setSwitching(true)
        setActionError("")

        try {
            await library.makeDefault(selectedId)
        } catch (failure) {
            setActionError(errorMessage(failure, "Interviews and roadmaps couldn't be switched to this resume. Please try again."))
        } finally {
            setSwitching(false)
        }
    }

    const deleteSelected = async () => {
        try {
            await library.remove(selectedId)
        } catch (failure) {
            // Already deleted, from another tab perhaps: refresh the list and treat it as done.
            if (failure?.response?.status !== 404) throw failure
            await refreshList()
        }
    }

    const afterDelete = () => {
        setChosenId(null)
        setNotice("")
    }

    let content

    if (!library.loaded) {
        content = <p role="status" className='px-4 pt-10 text-center text-sm text-black/60'>Loading your resumes…</p>
    } else if (library.loadError && library.items.length === 0) {
        content = (
            <div className='mx-auto max-w-md px-4 pt-10 text-center'>
                <p role="alert" className='text-sm text-red-700'>{errorMessage(library.loadError, "Your resumes couldn't be loaded.")}</p>
                <button type="button" onClick={refreshList}
                    className='mt-3 inline-flex min-h-10 items-center rounded-lg border border-black/15 px-3.5 text-sm font-semibold transition hover:border-black/40'>
                    Try again
                </button>
            </div>
        )
    } else if (replacing || library.items.length === 0) {
        content = (
            <UploadPanel
                hasExisting={library.items.length > 0}
                defaultRole={selectedResume?.report?.requestedRole ?? ""}
                onCancel={() => setReplacing(false)}
                onUploaded={finishUpload}
                onBalance={applyBalance}
            />
        )
    } else {
        content = (
            <>
                <div className='mx-auto max-w-6xl px-4 pt-6 sm:px-6'>
                    <div className='flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between'>
                        <div className='min-w-0 flex-1'>
                            <ResumeSwitcher items={library.items} selectedId={selectedId} onSelect={select} />
                        </div>

                        {selectedItem && !unscored && (selectedItem.isDefault ? (
                            <p className={`${CHIP} bg-black/5 text-black/70`}>
                                <FiStar aria-hidden="true" /> Used for interviews and roadmaps
                            </p>
                        ) : (
                            <button type="button" onClick={makeSelectedDefault} disabled={switching}
                                className={`${CHIP} border border-black/15 bg-white font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-60`}>
                                <FiStar aria-hidden="true" /> {switching ? "Switching…" : "Use for interviews and roadmaps"}
                            </button>
                        ))}
                    </div>

                    {actionError && <p role="alert" className='mt-2 text-sm text-red-700'>{actionError}</p>}
                </div>

                {unscored ? (
                    <UnscoredResume
                        key={selectedId}
                        item={selectedItem}
                        canUploadAnother={canUploadAnother}
                        onScore={scoreSelected}
                        onReplace={startReplacing}
                        onDelete={deleteSelected}
                        onDeleted={afterDelete}
                    />
                ) : selectedResume ? (
                    <ScorerReport
                        key={selectedId}
                        resume={selectedResume}
                        notice={notice}
                        canUploadAnother={canUploadAnother}
                        onReplace={startReplacing}
                        onDelete={deleteSelected}
                        onDeleted={afterDelete}
                        onRescored={showRescored}
                        onBalance={applyBalance}
                    />
                ) : detailError ? (
                    <p role="alert" className='mx-auto max-w-6xl px-4 pt-6 text-sm text-red-700 sm:px-6'>
                        {errorMessage(detailError, "This resume couldn't be loaded. Please try again.")}
                    </p>
                ) : (
                    <p role="status" className='mx-auto max-w-6xl px-4 pt-6 text-sm text-black/60 sm:px-6'>Loading this resume…</p>
                )}
            </>
        )
    }

    return (
        <div className='min-h-screen bg-white text-[#0A0A0A]'>
            <Navbar label="Resume Scorer" />
            <main className='pt-12'>{content}</main>
        </div>
    )
}

export default Scorer
