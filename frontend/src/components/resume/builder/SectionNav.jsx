import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react'
import { sectionStatus } from '../model/completion.js'
import { sectionLabel } from '../model/layout.js'
import AddSectionMenu from './AddSectionMenu.jsx'
import { CONTACT_LABEL, STATUS_TEXT } from './sectionMeta.js'
import { ICON_BUTTON } from './styles.js'

/**
 * A 5px dot: filled accent when the section is complete, an accent ring while
 * in progress, a divider ring when not started. It was a green tick, an amber
 * half-disc and a grey circle.
 */
function StatusDot({ status }) {
    const look =
        status === 'complete'
            ? 'bg-[var(--color-accent)]'
            : status === 'partial'
                ? 'border border-[var(--color-accent)]'
                : 'border border-[var(--color-divider)]'

    return <span aria-hidden='true' className={`h-[5px] w-[5px] shrink-0 rounded-full ${look}`} />
}

/**
 * The builder's section list. Each item shows whether the section is done;
 * "Arrange" reveals controls to reorder sections and hide them from the resume,
 * and "Add section" puts optional and custom sections on it.
 */
function SectionNav({ resume, sections, active, onSelect, arranging, onToggleArranging, onMove, onToggleHidden, addOptions, onAdd }) {
    const hidden = new Set(resume.settings.hidden)
    const orderable = sections.filter((key) => key !== 'contact')

    return (
        <nav aria-label='Resume sections' className='flex flex-col'>
            <div className='mb-[var(--space-2)] flex items-center justify-between gap-[var(--space-2)] pl-[9px]'>
                <h2 className='m-0 text-[10px] font-normal uppercase tracking-[0.12em] text-[var(--text-55)]'>Sections</h2>
                <button type='button' onClick={onToggleArranging} aria-pressed={arranging}
                    className='min-h-11 cursor-pointer rounded-[4px] px-[var(--space-2)] font-display text-[12px] font-semibold text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_10%,transparent)] sm:min-h-[28px]'>
                    {arranging ? 'Done' : 'Arrange'}
                </button>
            </div>

            <ol className='m-0 flex list-none flex-col gap-px p-0'>
                {sections.map((key) => {
                    const status = sectionStatus(resume, key)
                    const label = key === 'contact' ? CONTACT_LABEL : sectionLabel(resume, key)
                    const isActive = active === key
                    const isHidden = hidden.has(key)
                    const position = orderable.indexOf(key)

                    return (
                        <li key={key} className='flex items-center gap-[2px]'>
                            <button
                                type='button'
                                onClick={() => onSelect(key)}
                                aria-current={isActive ? 'step' : undefined}
                                className={`flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-[9px] rounded-[4px] px-[9px] py-[7px] text-left text-[13px] sm:min-h-0 ${
                                    isActive
                                        ? 'bg-[color-mix(in_srgb,var(--color-accent)_10%,transparent)] text-[var(--color-accent-800)] shadow-[inset_2px_0_0_var(--color-accent)]'
                                        : status === 'empty'
                                            ? 'text-[var(--text-60)] hover:bg-[var(--surface-55)]'
                                            : 'text-[var(--color-text)] hover:bg-[var(--surface-55)]'
                                }`}
                            >
                                <StatusDot status={status} />
                                <span className={`min-w-0 flex-1 truncate ${isHidden ? 'line-through decoration-1 opacity-60' : ''}`}>{label}</span>
                                <span className='sr-only'>, {STATUS_TEXT[status]}{isHidden ? ', hidden from the resume' : ''}</span>
                                {isHidden && !arranging ? <EyeOff size={13} strokeWidth={1.6} aria-hidden='true' className='shrink-0 opacity-60' /> : null}
                            </button>

                            {arranging && key !== 'contact' && (
                                <>
                                    <button type='button' className={ICON_BUTTON} disabled={position === 0}
                                        onClick={() => onMove(key, -1)} aria-label={`Move ${label} up`} title='Move up'>
                                        <ArrowUp size={13} strokeWidth={1.6} aria-hidden='true' />
                                    </button>
                                    <button type='button' className={ICON_BUTTON} disabled={position === orderable.length - 1}
                                        onClick={() => onMove(key, 1)} aria-label={`Move ${label} down`} title='Move down'>
                                        <ArrowDown size={13} strokeWidth={1.6} aria-hidden='true' />
                                    </button>
                                    <button type='button' className={ICON_BUTTON} onClick={() => onToggleHidden(key)}
                                        aria-pressed={isHidden}
                                        aria-label={isHidden ? `Show ${label} on the resume` : `Hide ${label} from the resume`}
                                        title={isHidden ? 'Show on resume' : 'Hide from resume'}>
                                        {isHidden ? <EyeOff size={13} strokeWidth={1.6} aria-hidden='true' /> : <Eye size={13} strokeWidth={1.6} aria-hidden='true' />}
                                    </button>
                                </>
                            )}
                        </li>
                    )
                })}
            </ol>

            {!arranging && (
                <div className='mt-[var(--space-3)]'>
                    <AddSectionMenu options={addOptions} onAdd={onAdd} variant='ghost' />
                </div>
            )}
        </nav>
    )
}

export default SectionNav
