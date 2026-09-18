import { useId } from 'react'
import { X } from 'lucide-react'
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
            className='m-auto w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-[4px] border border-[var(--color-divider)] bg-[var(--color-paper)] p-0 text-[var(--color-text)] shadow-[var(--shadow-lg)] backdrop:bg-[color-mix(in_srgb,var(--color-ink)_45%,transparent)]'
        >
            <div className='flex max-h-[calc(100dvh-2rem)] flex-col'>
                <div className='flex items-start justify-between gap-[var(--space-3)] border-b border-[var(--color-divider)] px-[var(--space-4)] py-[var(--space-3)] sm:px-[var(--space-5)]'>
                    <div className='min-w-0'>
                        <h2 id={titleId} className='m-0 font-display text-[19px] font-semibold'>{title}</h2>
                        {description && <p id={descriptionId} className='m-0 mt-[2px] text-[13px] leading-[1.6] text-[var(--text-60)]'>{description}</p>}
                    </div>
                    <button type='button' onClick={onClose} className={ICON_BUTTON} aria-label='Close'>
                        <X size={14} strokeWidth={1.6} aria-hidden='true' />
                    </button>
                </div>
                <div className='min-h-0 overflow-y-auto px-[var(--space-4)] py-[var(--space-4)] sm:px-[var(--space-5)]'>{children}</div>
            </div>
        </dialog>
    )
}

export default Dialog
