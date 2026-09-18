import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { errorMessage } from '../../utils/axios'
import { button } from '../controls'

/**
 * Delete one resume after a confirmation step. Its saved reports and builder
 * import go with it; the other resumes and past job matches stay.
 *
 * There is no red in this system, so the destructive button is the deepest
 * accent step, and the words — "Yes, delete" — carry the weight.
 */
function DeleteResume({ onDelete, onDeleted }) {
    const headingId = useId()
    const [confirming, setConfirming] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [error, setError] = useState("")

    const remove = async () => {
        setDeleting(true)
        setError("")

        try {
            await onDelete()
        } catch (failure) {
            setError(errorMessage(failure, "This resume couldn't be deleted. Please try again."))
            setDeleting(false)
            return
        }

        onDeleted?.()
    }

    return (
        <section aria-labelledby={headingId} className='mt-[var(--space-8)] border-t border-[var(--color-divider)] pt-[var(--space-4)]'>
            <h2 id={headingId} className='m-0 font-display text-[17px] font-semibold'>This resume's data</h2>
            <p className='m-0 mt-[var(--space-1)] max-w-[60ch] text-[14px] leading-[1.7] text-[var(--text-70)]'>
                FresherAI keeps this resume's text and reports so interviews, roadmaps and JD Match can use them.
                Deleting removes this resume and its reports. Your other resumes and past job matches stay.
            </p>

            {confirming ? (
                <div className='mt-[var(--space-3)] flex flex-wrap items-center gap-[var(--space-2)]'>
                    <span className='text-[14px] font-semibold'>Delete this resume and its reports?</span>
                    <button type="button" onClick={remove} disabled={deleting} className={button("danger", "sm")}>
                        {deleting ? "Deleting…" : "Yes, delete"}
                    </button>
                    <button type="button" onClick={() => setConfirming(false)} disabled={deleting} className={button("secondary", "sm")}>
                        Keep it
                    </button>
                </div>
            ) : (
                <button type="button" onClick={() => setConfirming(true)} className={`${button("secondary", "sm")} mt-[var(--space-3)]`}>
                    <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" /> Delete this resume
                </button>
            )}

            {error && <p role="alert" className='m-0 mt-[var(--space-2)] text-[13px] text-[var(--color-accent-800)]'>{error}</p>}
        </section>
    )
}

export default DeleteResume
