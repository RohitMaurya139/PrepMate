import { useId, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { ADD_SECTION_TEXT } from './sectionMeta.js'
import { ADD_BUTTON, GHOST_BUTTON } from './styles.js'

/**
 * "Add section": a disclosure listing the optional sections not on the resume
 * yet, and a custom section. Escape closes it and returns focus to the toggle.
 *
 * In the section list it is a quiet ghost row (`variant="ghost"`); above the
 * editor on small screens it keeps the dashed full-width button.
 */
function AddSectionMenu({ options, onAdd, variant = 'dashed' }) {
    const [open, setOpen] = useState(false)
    const listId = useId()
    const toggle = useRef(null)

    if (!options.length) return null

    const onKeyDown = (event) => {
        if (!open || event.key !== 'Escape') return

        event.preventDefault()
        setOpen(false)
        toggle.current?.focus()
    }

    return (
        <div onKeyDown={onKeyDown}>
            <button ref={toggle} type='button' aria-expanded={open} aria-controls={listId}
                onClick={() => setOpen((value) => !value)}
                className={variant === 'ghost' ? `${GHOST_BUTTON} w-full !justify-start !text-[12px]` : ADD_BUTTON}>
                <Plus size={14} strokeWidth={1.6} aria-hidden='true' /> Add section
            </button>

            {open && (
                <ul id={listId} className='m-0 mt-[6px] flex list-none flex-col gap-px rounded-[4px] border border-[var(--color-divider)] bg-[var(--color-paper)] p-[4px] shadow-[var(--shadow-sm)]'>
                    {options.map((key) => {
                        const { label, description } = ADD_SECTION_TEXT[key]

                        return (
                            <li key={key}>
                                <button
                                    type='button'
                                    aria-label={label}
                                    aria-describedby={`${listId}-${key}`}
                                    onClick={() => {
                                        setOpen(false)
                                        onAdd(key)
                                    }}
                                    className='flex min-h-11 w-full cursor-pointer flex-col items-start justify-center rounded-[4px] px-[9px] py-[6px] text-left hover:bg-[var(--surface-55)]'
                                >
                                    <span className='text-[13px]'>{label}</span>
                                    <span id={`${listId}-${key}`} className='text-[12px] leading-[1.5] text-[var(--text-55)]'>{description}</span>
                                </button>
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}

export default AddSectionMenu
