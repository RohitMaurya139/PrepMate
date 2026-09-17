import { useId, useState } from 'react'
import { FiTrash2 } from 'react-icons/fi'
import { errorMessage } from '../../utils/axios'
import { PANEL_TITLE } from './ui'

const SECONDARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3.5 text-sm font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-60'

/**
 * Delete one resume after a confirmation step. Its saved reports and builder
 * import go with it; the other resumes and past job matches stay.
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
        <section aria-labelledby={headingId} className='rounded-2xl border border-black/10 bg-[#fafafa] p-4 sm:p-5'>
            <h3 id={headingId} className={PANEL_TITLE}>This resume's data</h3>
            <p className='mt-1 max-w-prose text-sm leading-6 text-black/70'>
                FresherAI keeps this resume's text and reports so interviews, roadmaps and JD Match can use them.
                Deleting removes this resume and its reports. Your other resumes and past job matches stay.
            </p>

            {confirming ? (
                <div className='mt-3 flex flex-wrap items-center gap-2'>
                    <span className='text-sm font-medium text-[#0A0A0A]'>Delete this resume and its reports?</span>
                    <button type="button" onClick={remove} disabled={deleting}
                        className='inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-red-700 px-3.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-60'>
                        {deleting ? "Deleting…" : "Yes, delete"}
                    </button>
                    <button type="button" onClick={() => setConfirming(false)} disabled={deleting} className={SECONDARY}>Keep it</button>
                </div>
            ) : (
                <button type="button" onClick={() => setConfirming(true)}
                    className='mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 text-sm font-semibold text-red-700 transition hover:border-red-400'>
                    <FiTrash2 aria-hidden="true" /> Delete this resume
                </button>
            )}

            {error && <p role="alert" className='mt-2 text-sm text-red-700'>{error}</p>}
        </section>
    )
}

export default DeleteResume
