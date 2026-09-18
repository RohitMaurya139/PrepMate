import { useEffect } from 'react'

const VISIBLE_MS = 6000

/**
 * "Bullet removed · Undo". The live region stays mounted so screen readers
 * announce each new message; it never takes focus.
 */
function UndoToast({ action, onUndo, onDismiss }) {
    useEffect(() => {
        if (!action) return undefined

        const timer = setTimeout(onDismiss, VISIBLE_MS)
        return () => clearTimeout(timer)
    }, [action, onDismiss])

    return (
        // Above the phone bottom bar (72px) there, at the foot of the window elsewhere.
        <div role='status' aria-live='polite' className='pointer-events-none fixed inset-x-0 bottom-[84px] z-50 flex justify-center px-[var(--space-3)] md:bottom-[var(--space-4)]'>
            {action && (
                <div className='pointer-events-auto flex w-full max-w-sm items-center justify-between gap-[var(--space-3)] rounded-[4px] bg-[var(--color-ink)] py-[var(--space-2)] pl-[var(--space-4)] pr-[var(--space-2)] text-[14px] text-[var(--color-paper)] shadow-[var(--shadow-lg)]'>
                    <span>{action.label}</span>
                    <button type='button' onClick={onUndo}
                        className='min-h-11 cursor-pointer rounded-[4px] px-[var(--space-3)] font-display font-semibold text-[var(--color-accent-300)] hover:bg-[color-mix(in_srgb,var(--color-accent)_14%,transparent)] sm:min-h-[34px]'>
                        Undo
                    </button>
                </div>
            )}
        </div>
    )
}

export default UndoToast
