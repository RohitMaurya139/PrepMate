import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Upload } from 'lucide-react'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import { button, FIELD_LABEL, INPUT } from '../controls'
import { MAX_RESUMES } from '../resumeLibrary/libraryFormat'
import DeleteResume from './DeleteResume'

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
        <div className='mx-auto max-w-[1000px] px-[var(--space-3)] pb-[var(--space-10)] pt-[var(--space-6)] md:px-[var(--space-8)]'>
            <header className='border-b border-[var(--color-divider)] pb-[var(--space-4)]'>
                <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>Not scored yet</p>
                <h1 className='m-0 font-display text-[30px] font-normal leading-[1.15] tracking-[-0.02em] [overflow-wrap:anywhere]'>{item.label}</h1>
            </header>

            <form onSubmit={score} noValidate className='mt-[var(--space-6)] max-w-[62ch]'>
                <h2 className='m-0 font-display text-[22px] font-semibold'>Get this resume's report</h2>
                <p className='m-0 mt-[var(--space-2)] text-[15px] leading-[1.75] text-[var(--text-70)]'>
                    This resume was added for job matching, so it has no report yet. Scoring marks it out of 100 with the
                    exact lines to fix, and lets you use it for interviews and roadmaps.
                </p>

                <label htmlFor={roleId} className={`${FIELD_LABEL} mt-[var(--space-5)]`}>
                    Target role <span className='normal-case tracking-normal text-[var(--text-50)]'>(optional)</span>
                </label>
                <input
                    id={roleId}
                    value={targetRole}
                    onChange={(event) => setTargetRole(event.target.value)}
                    maxLength={120}
                    disabled={scoring}
                    autoComplete="off"
                    placeholder='e.g. Full Stack Developer'
                    className={`${INPUT} max-w-[360px]`}
                />

                {scoring && (
                    <p role="status" className='m-0 mt-[var(--space-3)] text-[14px] text-[var(--text-60)]'>
                        Scoring your resume. This can take up to a minute.
                    </p>
                )}

                {error && (
                    <p role="alert" className='m-0 mt-[var(--space-3)] border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[14px] text-[var(--color-accent-800)]'>
                        {error.message}
                        {error.needsCoins && (
                            <>
                                {" "}
                                <Link to="/billing" className='font-semibold text-[var(--color-accent-700)] underline underline-offset-2'>Buy coins</Link>
                            </>
                        )}
                    </p>
                )}

                <div className='mt-[var(--space-4)] flex flex-wrap gap-[var(--space-2)]'>
                    <button type="submit" disabled={scoring} className={button("primary")}>
                        {scoring ? "Scoring…" : `Score this resume${costLabel(pricing["resume-analysis"]?.coins)}`}
                    </button>
                    <button
                        type="button"
                        onClick={onReplace}
                        disabled={scoring || !canUploadAnother}
                        title={canUploadAnother ? undefined : `You can keep up to ${MAX_RESUMES} resumes. Delete one first.`}
                        className={button("secondary")}
                    >
                        <Upload size={14} strokeWidth={1.6} aria-hidden="true" /> Upload another
                    </button>
                </div>
            </form>

            <DeleteResume onDelete={onDelete} onDeleted={onDeleted} />
        </div>
    )
}

export default UnscoredResume
