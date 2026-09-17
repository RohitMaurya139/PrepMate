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
        <div role='status' aria-live='polite' className='pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-3'>
            {action && (
                <div className='pointer-events-auto flex w-full max-w-sm items-center justify-between gap-3 rounded-xl bg-[#111111] py-2 pl-4 pr-2 text-sm text-white shadow-[0_8px_30px_rgba(0,0,0,0.3)]'>
                    <span>{action.label}</span>
                    <button type='button' onClick={onUndo}
                        className='min-h-11 rounded-lg px-3 font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:min-h-9'>
                        Undo
                    </button>
                </div>
            )}
        </div>
    )
}

export default UndoToast
