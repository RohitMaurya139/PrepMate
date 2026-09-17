import { useId, useRef, useState } from 'react'
import { FiPlus } from 'react-icons/fi'
import { ADD_SECTION_TEXT } from './sectionMeta.js'
import { ADD_BUTTON } from './styles.js'

/**
 * "Add section": a disclosure listing the optional sections not on the resume
 * yet, and a custom section. Escape closes it and returns focus to the toggle.
 */
function AddSectionMenu({ options, onAdd }) {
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
                onClick={() => setOpen((value) => !value)} className={ADD_BUTTON}>
                <FiPlus aria-hidden='true' /> Add section
            </button>

            {open && (
                <ul id={listId} className='mt-1.5 flex flex-col gap-0.5 rounded-xl border border-black/10 bg-white p-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.06)]'>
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
                                    className='flex min-h-11 w-full flex-col items-start justify-center rounded-lg px-2.5 py-1.5 text-left transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25'
                                >
                                    <span className='text-sm font-medium text-[#0A0A0A]'>{label}</span>
                                    <span id={`${listId}-${key}`} className='text-xs text-black/50'>{description}</span>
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
