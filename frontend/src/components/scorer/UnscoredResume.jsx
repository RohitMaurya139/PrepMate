import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiLoader, FiRefreshCw } from 'react-icons/fi'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import DeleteResume from './DeleteResume'
import { PANEL, PANEL_TITLE } from './ui'

const PRIMARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-sm font-semibold text-white transition hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-60'
const SECONDARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3.5 text-sm font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-60'

/**
 * A resume added from the JD Match page, which has no score yet: offer the
 * analysis (with the same optional target role as an upload), another upload,
 * or deleting it.
 */
function UnscoredResume({ item, canUploadAnother = true, onScore, onReplace, onDelete, onDeleted }) {
    const pricing = usePricing()
    const roleId = useId()

    const [targetRole, setTargetRole] = useState("")
    const [scoring, setScoring] = useState(false)
    const [error, setError] = useState(null)

    const score = async (event) => {
        event.preventDefault()
        setScoring(true)
        setError(null)

        try {
            await onScore(targetRole)
        } catch (failure) {
            setError({
                message: errorMessage(failure, "This resume couldn't be scored. Please try again."),
                needsCoins: isInsufficientCoins(failure),
            })
        } finally {
            setScoring(false)
        }
    }

    return (
        <div className='mx-auto max-w-6xl space-y-4 px-4 pb-12 pt-6 sm:px-6'>
            <header className='min-w-0'>
                <p className='text-xs font-semibold uppercase tracking-wide text-black/60'>Not scored yet</p>
                <h1 className='mt-0.5 text-2xl font-bold text-[#0A0A0A] [overflow-wrap:anywhere]'>{item.label}</h1>
            </header>

            <form onSubmit={score} noValidate className={PANEL}>
                <h2 className={PANEL_TITLE}>Get this resume's report</h2>
                <p className='mt-1 max-w-prose text-sm leading-6 text-black/70'>
                    This resume was added for job matching, so it has no report yet. Scoring marks it out of 100 with the
                    exact lines to fix, and lets you use it for interviews and roadmaps.
                </p>

                <label htmlFor={roleId} className='mt-4 block text-xs font-semibold uppercase tracking-wide text-black/70'>
                    Target role <span className='font-normal normal-case text-black/60'>(optional)</span>
                </label>
                <input
                    id={roleId}
                    value={targetRole}
                    onChange={(event) => setTargetRole(event.target.value)}
                    maxLength={120}
                    disabled={scoring}
                    autoComplete="off"
                    placeholder='e.g. Full Stack Developer'
                    className='mt-1.5 h-11 w-full max-w-sm rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] outline-none transition focus:border-black/50 disabled:opacity-60'
                />

                {scoring && (
                    <p role="status" className='mt-3 flex items-center gap-2 text-sm text-black/60'>
                        <FiLoader className='motion-safe:animate-spin' aria-hidden="true" /> Scoring your resume. This can take up to a minute.
                    </p>
                )}

                {error && (
                    <p role="alert" className='mt-3 text-sm text-red-700'>
                        {error.message}
                        {error.needsCoins && <> <Link to="/billing" className='font-semibold underline underline-offset-2'>Buy coins</Link></>}
                    </p>
                )}

                <div className='mt-4 flex flex-wrap gap-2'>
                    <button type="submit" disabled={scoring} className={PRIMARY}>
                        {scoring ? "Scoring…" : `Score this resume${costLabel(pricing["resume-analysis"]?.coins)}`}
                    </button>
                    <button type="button" onClick={onReplace} disabled={scoring || !canUploadAnother}
                        title={canUploadAnother ? undefined : "You can keep up to 5 resumes. Delete one first."}
                        className={SECONDARY}>
                        <FiRefreshCw aria-hidden="true" /> Upload another
                    </button>
                </div>
            </form>

            <DeleteResume onDelete={onDelete} onDeleted={onDeleted} />
        </div>
    )
}

export default UnscoredResume
