import { useId, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import { CAPS } from '../model/schema.js'
import { BUTTON, FIELD, HINT, ICON_BUTTON, LABEL, PRIMARY_BUTTON } from './styles.js'

/**
 * The open section's heading. Built-in sections can be renamed (`onRename`);
 * an empty name goes back to the standard heading, which ATS parsers look for.
 */
function SectionHeading({ label, standardLabel, headingRef, onRename }) {
    const [draft, setDraft] = useState(null)
    const inputId = useId()
    const refocus = useRef(false)

    const editing = draft !== null

    // After saving or cancelling, focus goes back to the rename button.
    const bindRenameButton = (node) => {
        if (node && refocus.current) {
            refocus.current = false
            node.focus()
        }
    }

    const finish = (save) => {
        if (save) onRename(draft)
        refocus.current = true
        setDraft(null)
    }

    return (
        <>
            <div className='flex min-w-0 items-center gap-[var(--space-1)]'>
                <h1 ref={headingRef} tabIndex={-1} className='m-0 min-w-0 font-display text-[24px] font-normal leading-[1.15] tracking-[-0.015em] outline-none sm:text-[26px]'>{label}</h1>
                {onRename && !editing && (
                    <button ref={bindRenameButton} type='button' onClick={() => setDraft(label)} className={ICON_BUTTON}
                        aria-label={`Rename the ${label} heading`} title='Rename heading'>
                        <Pencil size={13} strokeWidth={1.6} aria-hidden='true' />
                    </button>
                )}
            </div>

            {editing && (
                <form
                    className='mt-[var(--space-2)] flex flex-col gap-[6px]'
                    onSubmit={(event) => {
                        event.preventDefault()
                        finish(true)
                    }}
                >
                    <label htmlFor={inputId} className={LABEL}>Section heading</label>
                    <div className='flex flex-wrap items-center gap-[var(--space-2)]'>
                        <input
                            id={inputId}
                            autoFocus
                            value={draft}
                            maxLength={CAPS.headingChars}
                            placeholder={standardLabel}
                            aria-describedby={`${inputId}-hint`}
                            onChange={(event) => setDraft(event.target.value)}
                            onFocus={(event) => event.target.select()}
                            onKeyDown={(event) => {
                                if (event.key === 'Escape') {
                                    event.preventDefault()
                                    finish(false)
                                }
                            }}
                            className={`${FIELD} min-w-0 flex-1 sm:max-w-sm`}
                        />
                        <button type='submit' className={PRIMARY_BUTTON}>Save</button>
                        <button type='button' onClick={() => finish(false)} className={BUTTON}>Cancel</button>
                    </div>
                    <p id={`${inputId}-hint`} className={`${HINT} m-0`}>
                        Leave it empty to use “{standardLabel}”. Standard headings are the easiest for applicant tracking systems to read.
                    </p>
                </form>
            )}
        </>
    )
}

export default SectionHeading
