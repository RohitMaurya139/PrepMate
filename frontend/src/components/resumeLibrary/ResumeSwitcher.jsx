import { useId } from 'react'
import { MAX_RESUMES, resumeMeta } from './libraryFormat'

/**
 * The Scorer's row of resumes: pick one to see its analysis. A ruled strip of
 * radio tabs — the selected one carries the accent tint and an inset accent
 * rule, the way the JD match picker marks its choice.
 */
function ResumeSwitcher({ items, selectedId, onSelect }) {
    const labelId = useId()

    return (
        <div className='min-w-0'>
            <p id={labelId} className='m-0 mb-[6px] text-[10px] uppercase tracking-[0.12em] text-[var(--text-55)]'>
                Your resumes · <span className='tnum'>{items.length} of {MAX_RESUMES}</span>
            </p>

            <div role="radiogroup" aria-labelledby={labelId} className='flex gap-[var(--space-2)] overflow-x-auto pb-[2px]'>
                {items.map((item) => {
                    const selected = item._id === selectedId

                    return (
                        <button
                            key={item._id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => onSelect(item._id)}
                            className={`w-48 shrink-0 cursor-pointer rounded-[4px] border px-[var(--space-3)] py-[var(--space-2)] text-left ${
                                selected
                                    ? "border-[var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)] shadow-[inset_2px_0_0_var(--color-accent)]"
                                    : "border-[var(--color-divider)] hover:bg-[var(--surface-55)]"
                            }`}
                        >
                            <span className='flex items-center gap-[6px]'>
                                <span className='truncate text-[13px] font-semibold'>{item.label}</span>
                                {item.isDefault && (
                                    <span className='shrink-0 rounded-[2px] border border-[var(--color-accent-400)] px-[5px] text-[9px] uppercase tracking-[0.08em] text-[var(--color-accent-800)]'>
                                        Default
                                    </span>
                                )}
                            </span>
                            <span className='mt-[2px] block text-[11px] text-[var(--text-55)]'>{resumeMeta(item)}</span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

export default ResumeSwitcher
