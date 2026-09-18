import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { editedLabel } from './savedResumes.js'
import { BUTTON, FIELD, HINT, LABEL, PRIMARY_BUTTON } from './styles.js'

const TITLE_CHARS = 80

const ACTION =
    'inline-flex min-h-11 cursor-pointer items-center gap-[6px] rounded-[4px] px-[var(--space-2)] font-display text-[13px] font-semibold text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_10%,transparent)] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[32px]'

const ICON = { size: 14, strokeWidth: 1.6, 'aria-hidden': 'true' }

/**
 * The small "Switch" button beside the open resume's name, with the account's
 * saved resumes behind it: open another, start a new one, or duplicate, rename
 * or delete the open one. The builder header shows the name itself.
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
        <div ref={wrapper} onKeyDown={onKeyDown} className='shrink-0'>
            <button
                ref={toggleButton}
                type='button'
                onClick={toggle}
                disabled={disabled}
                aria-expanded={open}
                aria-controls={panelId}
                aria-label={`${title}, switch resume`}
                title={title}
                className='inline-flex min-h-11 cursor-pointer items-center gap-[4px] rounded-[4px] border border-[var(--color-divider)] px-[7px] py-[2px] font-display text-[11px] font-semibold hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[24px]'
            >
                Switch
                <ChevronDown size={12} strokeWidth={1.8} aria-hidden='true' className={`shrink-0 transition-transform duration-150 ease-out ${open ? 'rotate-180' : ''}`} />
            </button>

            {/* Positioned against the header row, so on a phone it spans the screen instead of running off one side. */}
            {open && (
                <div id={panelId}
                    className='absolute inset-x-[var(--space-3)] top-full z-40 mt-[4px] rounded-[4px] border border-[var(--color-divider)] bg-[var(--color-paper)] p-[var(--space-2)] text-[var(--color-text)] shadow-[var(--shadow-lg)] sm:inset-x-auto sm:left-[var(--space-6)] sm:w-[24rem]'>
                    <p className='m-0 px-[9px] pb-[6px] pt-[4px] text-[11px] uppercase tracking-[0.08em] text-[var(--text-55)]'>Your resumes · {drafts.length} of {limit}</p>

                    {drafts.length ? (
                        <ul aria-label='Your resumes' className='m-0 flex max-h-[min(50dvh,20rem)] list-none flex-col gap-px overflow-y-auto p-0'>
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
                                            className={`flex min-h-11 w-full cursor-pointer items-center gap-[var(--space-2)] rounded-[4px] px-[9px] py-[6px] text-left disabled:cursor-wait ${
                                                isOpen
                                                    ? 'bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)] shadow-[inset_2px_0_0_var(--color-accent)]'
                                                    : 'hover:bg-[var(--surface-55)]'
                                            }`}
                                        >
                                            <span className='flex h-4 w-4 shrink-0 items-center justify-center text-[var(--color-accent-700)]'>
                                                {isOpen && <Check {...ICON} />}
                                            </span>
                                            <span className='flex min-w-0 flex-col'>
                                                <span className='truncate text-[14px]'>{draft.title}</span>
                                                <span className='text-[12px] text-[var(--text-55)]'>{busy === kind ? 'Opening…' : editedLabel(draft.updatedAt)}</span>
                                            </span>
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    ) : (
                        <p className='m-0 px-[9px] py-[var(--space-2)] text-[13px] text-[var(--text-60)]'>This resume is saved to your account as soon as you start writing.</p>
                    )}

                    <div className='mt-[6px] flex flex-wrap gap-[4px] border-t border-[var(--color-divider)] pt-[6px]'>
                        <button type='button' onClick={() => run('new', saved.createResume)} disabled={Boolean(busy) || full} className={ACTION}>
                            <Plus {...ICON} /> {busy === 'new' ? 'Creating…' : 'New resume'}
                        </button>
                        {current && (
                            <>
                                <button type='button' onClick={() => run('duplicate', saved.duplicateResume)} disabled={Boolean(busy) || full}
                                    aria-label='Duplicate this resume' className={ACTION}>
                                    <Copy {...ICON} /> {busy === 'duplicate' ? 'Duplicating…' : 'Duplicate'}
                                </button>
                                <button ref={renameButton} type='button' disabled={Boolean(busy)} aria-label='Rename this resume'
                                    aria-expanded={renaming !== null} className={ACTION}
                                    onClick={() => {
                                        setProblem('')
                                        setRenaming(title)
                                    }}>
                                    <Pencil {...ICON} /> Rename
                                </button>
                                <button type='button' onClick={remove} disabled={Boolean(busy)} aria-label='Delete this resume'
                                    className={`${ACTION} !text-[var(--color-accent-800)] hover:!bg-[color-mix(in_srgb,var(--color-accent-800)_10%,transparent)]`}>
                                    <Trash2 {...ICON} /> {busy === 'delete' ? 'Deleting…' : 'Delete'}
                                </button>
                            </>
                        )}
                    </div>

                    {full && <p className={`${HINT} m-0 px-[9px] pt-[4px]`}>{limit} resumes is the most you can keep. Delete one to make room for another.</p>}

                    {renaming !== null && (
                        <form
                            className='mt-[6px] flex flex-col gap-[6px] border-t border-[var(--color-divider)] px-[4px] pt-[var(--space-2)]'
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
                            <p id={`${renameId}-hint`} className={`${HINT} m-0`}>Only you see this name. It isn&apos;t printed on the resume.</p>
                            <div className='flex gap-[var(--space-2)]'>
                                <button type='submit' disabled={Boolean(busy) || !renaming.trim()} className={PRIMARY_BUTTON}>
                                    {busy === 'rename' ? 'Saving…' : 'Save name'}
                                </button>
                                <button type='button' onClick={stopRenaming} className={BUTTON}>Cancel</button>
                            </div>
                        </form>
                    )}

                    {problem && <p role='alert' className='m-0 mt-[6px] border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[12px] leading-[1.6] text-[var(--color-accent-800)]'>{problem}</p>}
                    <p role='status' className='sr-only'>{busy ? 'Working on it…' : ''}</p>
                </div>
            )}
        </div>
    )
}

export default ResumeSwitcher
