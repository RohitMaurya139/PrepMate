import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Star } from 'lucide-react'
import { getLibraryResume } from '../apis/resume.api'
import AppShell from '../components/AppShell'
import { button } from '../components/controls'
import ResumeSwitcher from '../components/resumeLibrary/ResumeSwitcher'
import { MAX_RESUMES, selectedResumeId } from '../components/resumeLibrary/libraryFormat'
import { useResumeLibrary } from '../components/resumeLibrary/useResumeLibrary'
import ScorerReport from '../components/scorer/ScorerReport'
import UnscoredResume from '../components/scorer/UnscoredResume'
import UploadPanel from '../components/scorer/UploadPanel'
import { setResume } from '../redux/resumeSlice'
import { errorMessage } from '../utils/axios'

/**
 * The resume scorer: every resume in the library, the marking-scheme report
 * for the selected one (or the offer to score it), and the upload form. The
 * service charges analyses itself (refunding failures), reuses a saved report
 * for identical text, and returns the new balance.
 */
function Scorer({ user, setUser, onSignOut }) {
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
        content = (
            <div aria-busy="true" aria-label="Loading your resumes" className='px-[var(--space-3)] pt-[var(--space-6)] md:px-[var(--space-8)]'>
                <div className='skeleton h-[11px] w-[160px]' />
                <div className='skeleton mt-[var(--space-2)] h-[30px] w-[320px] max-w-full' />
                <div className='skeleton mt-[var(--space-6)] h-[200px] w-full' />
            </div>
        )
    } else if (library.loadError && library.items.length === 0) {
        content = (
            <div className='mx-auto max-w-[480px] px-[var(--space-4)] pt-[var(--space-10)] text-center'>
                <p role="alert" className='m-0 text-[15px] leading-[1.7] text-[var(--text-70)]'>
                    {errorMessage(library.loadError, "Your resumes couldn't be loaded.")}
                </p>
                <button type="button" onClick={refreshList} className={`${button("primary", "sm")} mt-[var(--space-3)]`}>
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
                <div className='flex flex-col gap-[var(--space-3)] border-b border-[var(--color-divider)] px-[var(--space-3)] py-[var(--space-3)] md:px-[var(--space-8)] lg:flex-row lg:items-end lg:justify-between'>
                    <ResumeSwitcher items={library.items} selectedId={selectedId} onSelect={select} />

                    {selectedItem && !unscored && (selectedItem.isDefault ? (
                        <p className='m-0 inline-flex items-center gap-[6px] text-[13px] text-[var(--text-60)]'>
                            <Star size={14} strokeWidth={1.5} className='text-[var(--color-accent-700)]' aria-hidden="true" /> Used for interviews and roadmaps
                        </p>
                    ) : (
                        <button type="button" onClick={makeSelectedDefault} disabled={switching} className={button("secondary", "sm")}>
                            <Star size={14} strokeWidth={1.5} aria-hidden="true" /> {switching ? "Switching…" : "Use for interviews and roadmaps"}
                        </button>
                    ))}

                    {actionError && (
                        <p role="alert" className='m-0 text-[13px] text-[var(--color-accent-800)] lg:basis-full'>{actionError}</p>
                    )}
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
                        title={selectedItem?.label}
                        resumeCount={library.items.length}
                        notice={notice}
                        canUploadAnother={canUploadAnother}
                        onReplace={startReplacing}
                        onDelete={deleteSelected}
                        onDeleted={afterDelete}
                        onRescored={showRescored}
                        onBalance={applyBalance}
                    />
                ) : detailError ? (
                    <p role="alert" className='m-0 px-[var(--space-4)] pt-[var(--space-6)] text-[14px] text-[var(--color-accent-800)] md:px-[var(--space-8)]'>
                        {errorMessage(detailError, "This resume couldn't be loaded. Please try again.")}
                    </p>
                ) : (
                    <div aria-busy="true" aria-label="Loading this resume" className='px-[var(--space-3)] pt-[var(--space-6)] md:px-[var(--space-8)]'>
                        <div className='skeleton h-[30px] w-[320px] max-w-full' />
                        <div className='skeleton mt-[var(--space-4)] h-[220px] w-full' />
                    </div>
                )}
            </>
        )
    }

    return (
        <AppShell user={user} onSignOut={onSignOut ?? (() => setUser(null))}>
            {content}
        </AppShell>
    )
}

export default Scorer
