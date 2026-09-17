import { useId } from 'react'
import { FiX } from 'react-icons/fi'
import { ICON_BUTTON } from '../styles.js'

/**
 * A modal built on the native <dialog>: focus stays inside while it is open,
 * Escape closes it, and focus returns to whatever opened it. Children stay
 * mounted while it is closed, so typed input survives closing and reopening.
 */
function Dialog({ open, onClose, title, description, children }) {
    const titleId = useId()
    const descriptionId = useId()

    const bind = (node) => {
        if (!node) return
        if (open && !node.open) node.showModal()
        if (!open && node.open) node.close()
    }

    return (
        <dialog
            ref={bind}
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            // Escape, or a close() made here: report it once, while the parent still thinks it's open.
            onClose={() => {
                if (open) onClose()
            }}
            className='m-auto w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl border border-black/10 bg-white p-0 text-[#0A0A0A] shadow-2xl backdrop:bg-black/40'
        >
            <div className='flex max-h-[calc(100dvh-2rem)] flex-col'>
                <div className='flex items-start justify-between gap-3 border-b border-black/8 px-4 py-3 sm:px-5'>
                    <div className='min-w-0'>
                        <h2 id={titleId} className='text-base font-bold sm:text-lg'>{title}</h2>
                        {description && <p id={descriptionId} className='mt-0.5 text-sm leading-6 text-black/55'>{description}</p>}
                    </div>
                    <button type='button' onClick={onClose} className={ICON_BUTTON} aria-label='Close'>
                        <FiX aria-hidden='true' />
                    </button>
                </div>
                <div className='min-h-0 overflow-y-auto px-4 py-4 sm:px-5'>{children}</div>
            </div>
        </dialog>
    )
}

export default Dialog
