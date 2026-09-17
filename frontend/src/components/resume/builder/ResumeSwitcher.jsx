import { useEffect, useId, useRef, useState } from 'react'
import { FiCheck, FiChevronDown, FiCopy, FiEdit2, FiPlus, FiTrash2 } from 'react-icons/fi'
import { editedLabel } from './savedResumes.js'
import { BUTTON, FIELD, HINT, LABEL, PRIMARY_BUTTON } from './styles.js'

const TITLE_CHARS = 80

const ACTION =
    'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-black/70 transition hover:bg-black/5 hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-9'

/**
 * The open resume's name, with the account's saved resumes behind it: open
 * another, start a new one, or duplicate, rename or delete the open one.
 *
 * A disclosure rather than an ARIA menu, like "Add section": everything is
 * reached with Tab, Escape closes it and returns focus to the toggle, and a
 * click outside closes it. `onSwitch(kind)` runs after another resume opens
 * ("open:<id>", "new", "duplicate" or "delete").
 */
function ResumeSwitcher({ saved, onSwitch, disabled = false }) {
    const [open, setOpen] = useState(false)
    const [renaming, setRenaming] = useState(null)
    const [busy, setBusy] = useState('')
    const [problem, setProblem] = useState('')
    const panelId = useId()
    const renameId = useId()
    const wrapper = useRef(null)
    const toggleButton = useRef(null)
    const renameButton = useRef(null)

    const { current, drafts, limit } = saved
    const title = current?.title ?? 'My resume'
    const full = drafts.length >= limit

    useEffect(() => {
        if (!open) return undefined

        const onPointerDown = (event) => {
            if (wrapper.current?.contains(event.target)) return

            setOpen(false)
            setRenaming(null)
        }

        document.addEventListener('pointerdown', onPointerDown)

        return () => document.removeEventListener('pointerdown', onPointerDown)
    }, [open])

    const close = () => {
        setOpen(false)
        setRenaming(null)
        toggleButton.current?.focus()
    }

    const toggle = () => {
        if (open) {
            close()
            return
        }

        setProblem('')
        setOpen(true)
        saved.refresh()
    }

    /** Run an action; when it works, close the panel and, if another resume opened, tell the builder. */
    const run = async (kind, action, switches = true) => {
        setBusy(kind)
        setProblem('')

        const result = await action()

        setBusy('')

        if (!result.ok) {
            setProblem(result.message)
            return
        }

        close()
        if (switches) onSwitch?.(kind)
    }

    const remove = () => {
        if (!window.confirm(`Delete “${title}”? This can’t be undone.`)) return

        run('delete', saved.deleteResume)
    }

    const stopRenaming = () => {
        setRenaming(null)
        renameButton.current?.focus()
    }

    const onKeyDown = (event) => {
        if (!open || event.key !== 'Escape') return

        event.preventDefault()

        if (renaming !== null) stopRenaming()
        else close()
    }

    return (
        <div ref={wrapper} onKeyDown={onKeyDown} className='min-w-0 sm:max-w-[16rem]'>
            <button
                ref={toggleButton}
                type='button'
                onClick={toggle}
                disabled={disabled}
                aria-expanded={open}
                aria-controls={panelId}
                aria-label={`${title}, switch resume`}
                title={title}
                className='inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-black/10 bg-white px-2.5 text-sm font-medium text-black/75 transition hover:border-black/30 hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9'
            >
                <span className='truncate'>{title}</span>
                <FiChevronDown aria-hidden='true' className={`shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
            </button>

            {/* Positioned against the header row, so on a phone it spans the screen instead of running off one side. */}
            {open && (
                <div id={panelId}
                    className='absolute inset-x-3 top-full z-40 mt-1 rounded-xl border border-black/10 bg-white p-2 text-[#0A0A0A] shadow-[0_8px_30px_rgba(0,0,0,0.12)] sm:inset-x-auto sm:left-5 sm:w-[24rem]'>
                    <p className='px-2.5 pb-1.5 pt-1 text-xs font-semibold text-black/55'>Your resumes · {drafts.length} of {limit}</p>

                    {drafts.length ? (
                        <ul aria-label='Your resumes' className='flex max-h-[min(50dvh,20rem)] flex-col gap-0.5 overflow-y-auto'>
                            {drafts.map((draft) => {
                                const isOpen = draft.id === current?.id
                                const kind = `open:${draft.id}`

                                return (
                                    <li key={draft.id}>
                                        <button
                                            type='button'
                                            aria-current={isOpen ? 'true' : undefined}
                                            disabled={Boolean(busy)}
                                            onClick={() => (isOpen ? close() : run(kind, () => saved.openDraft(draft.id)))}
                                            className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 disabled:cursor-wait ${isOpen ? 'bg-black/[0.04]' : ''}`}
                                        >
                                            <span className='flex h-4 w-4 shrink-0 items-center justify-center text-emerald-700'>
                                                {isOpen && <FiCheck aria-hidden='true' />}
                                            </span>
                                            <span className='flex min-w-0 flex-col'>
                                                <span className='truncate text-sm font-medium'>{draft.title}</span>
                                                <span className='text-xs text-black/50'>{busy === kind ? 'Opening…' : editedLabel(draft.updatedAt)}</span>
                                            </span>
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    ) : (
                        <p className='px-2.5 py-2 text-sm text-black/60'>This resume is saved to your account as soon as you start writing.</p>
                    )}

                    <div className='mt-1.5 flex flex-wrap gap-1 border-t border-black/8 pt-1.5'>
                        <button type='button' onClick={() => run('new', saved.createResume)} disabled={Boolean(busy) || full} className={ACTION}>
                            <FiPlus aria-hidden='true' /> {busy === 'new' ? 'Creating…' : 'New resume'}
                        </button>
                        {current && (
                            <>
                                <button type='button' onClick={() => run('duplicate', saved.duplicateResume)} disabled={Boolean(busy) || full}
                                    aria-label='Duplicate this resume' className={ACTION}>
                                    <FiCopy aria-hidden='true' /> {busy === 'duplicate' ? 'Duplicating…' : 'Duplicate'}
                                </button>
                                <button ref={renameButton} type='button' disabled={Boolean(busy)} aria-label='Rename this resume'
                                    aria-expanded={renaming !== null} className={ACTION}
                                    onClick={() => {
                                        setProblem('')
                                        setRenaming(title)
                                    }}>
                                    <FiEdit2 aria-hidden='true' /> Rename
                                </button>
                                <button type='button' onClick={remove} disabled={Boolean(busy)} aria-label='Delete this resume'
                                    className={`${ACTION} hover:bg-red-50 hover:text-red-700`}>
                                    <FiTrash2 aria-hidden='true' /> {busy === 'delete' ? 'Deleting…' : 'Delete'}
                                </button>
                            </>
                        )}
                    </div>

                    {full && <p className={`${HINT} px-2.5 pt-1`}>{limit} resumes is the most you can keep. Delete one to make room for another.</p>}

                    {renaming !== null && (
                        <form
                            className='mt-1.5 flex flex-col gap-1.5 border-t border-black/8 px-1 pt-2'
                            onSubmit={(event) => {
                                event.preventDefault()
                                run('rename', () => saved.renameResume(renaming), false)
                            }}
                        >
                            <label htmlFor={renameId} className={LABEL}>Resume name</label>
                            <input
                                id={renameId}
                                autoFocus
                                value={renaming}
                                maxLength={TITLE_CHARS}
                                aria-describedby={`${renameId}-hint`}
                                onChange={(event) => setRenaming(event.target.value)}
                                onFocus={(event) => event.target.select()}
                                className={FIELD}
                            />
                            <p id={`${renameId}-hint`} className={HINT}>Only you see this name. It isn&apos;t printed on the resume.</p>
                            <div className='flex gap-2'>
                                <button type='submit' disabled={Boolean(busy) || !renaming.trim()} className={PRIMARY_BUTTON}>
                                    {busy === 'rename' ? 'Saving…' : 'Save name'}
                                </button>
                                <button type='button' onClick={stopRenaming} className={BUTTON}>Cancel</button>
                            </div>
                        </form>
                    )}

                    {problem && <p role='alert' className='mt-1.5 rounded-lg bg-red-50 px-2.5 py-2 text-xs leading-5 text-red-700'>{problem}</p>}
                    <p role='status' className='sr-only'>{busy ? 'Working on it…' : ''}</p>
                </div>
            )}
        </div>
    )
}

export default ResumeSwitcher
