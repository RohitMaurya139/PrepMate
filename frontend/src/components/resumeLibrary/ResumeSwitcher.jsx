import { useId } from 'react'
import { MAX_RESUMES, resumeMeta } from './libraryFormat'

/** The Scorer's row of resumes: pick one to see its analysis. */
function ResumeSwitcher({ items, selectedId, onSelect }) {
    const labelId = useId()

    return (
        <div>
            <p id={labelId} className='mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-black/40'>
                Your resumes ({items.length} of {MAX_RESUMES})
            </p>

            <div role="radiogroup" aria-labelledby={labelId} className='flex gap-2 overflow-x-auto pb-1'>
                {items.map((item) => {
                    const selected = item._id === selectedId

                    return (
                        <button key={item._id} type="button" role="radio" aria-checked={selected} onClick={() => onSelect(item._id)}
                            className={`w-48 shrink-0 rounded-xl border-2 px-3 py-2 text-left transition ${selected ? "border-black bg-black/[0.03]" : "border-black/10 hover:border-black/30"}`}>
                            <span className='flex items-center gap-1.5'>
                                <span className='truncate text-xs font-semibold'>{item.label}</span>
                                {item.isDefault && (
                                    <span className='shrink-0 rounded bg-black/5 px-1.5 py-0.5 text-[9px] font-medium text-black/60'>Default</span>
                                )}
                            </span>
                            <span className='mt-0.5 block text-[10px] text-black/45'>{resumeMeta(item)}</span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

export default ResumeSwitcher
