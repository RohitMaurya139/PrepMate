import { FiArrowDown, FiArrowUp, FiCheckCircle, FiCircle, FiEye, FiEyeOff } from 'react-icons/fi'
import { sectionStatus } from '../model/completion.js'
import { sectionLabel } from '../model/layout.js'
import AddSectionMenu from './AddSectionMenu.jsx'
import { CONTACT_LABEL, STATUS_TEXT } from './sectionMeta.js'
import { ICON_BUTTON } from './styles.js'

function StatusIcon({ status, active }) {
    if (status === 'complete') {
        return <FiCheckCircle aria-hidden='true' className={`shrink-0 ${active ? 'text-emerald-300' : 'text-emerald-600'}`} />
    }

    if (status === 'partial') {
        return (
            <span aria-hidden='true'
                className={`inline-block h-3.5 w-3.5 shrink-0 rounded-full border-2 ${active ? 'border-amber-300 bg-[linear-gradient(90deg,var(--color-amber-300)_50%,transparent_50%)]' : 'border-amber-500 bg-[linear-gradient(90deg,var(--color-amber-500)_50%,transparent_50%)]'}`} />
        )
    }

    return <FiCircle aria-hidden='true' className={`shrink-0 ${active ? 'text-white/50' : 'text-black/25'}`} />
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
        <nav aria-label='Resume sections' className='flex flex-col gap-2'>
            <div className='flex items-center justify-between gap-2'>
                <h2 className='text-xs font-semibold uppercase tracking-wider text-black/45'>Sections</h2>
                <button type='button' onClick={onToggleArranging} aria-pressed={arranging}
                    className='min-h-11 rounded-lg px-2.5 text-xs font-semibold text-black/60 transition hover:bg-black/5 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 sm:min-h-8'>
                    {arranging ? 'Done' : 'Arrange'}
                </button>
            </div>

            <ol className='flex flex-col gap-0.5'>
                {sections.map((key) => {
                    const status = sectionStatus(resume, key)
                    const label = key === 'contact' ? CONTACT_LABEL : sectionLabel(resume, key)
                    const isActive = active === key
                    const isHidden = hidden.has(key)
                    const position = orderable.indexOf(key)

                    return (
                        <li key={key} className='flex items-center gap-0.5'>
                            <button
                                type='button'
                                onClick={() => onSelect(key)}
                                aria-current={isActive ? 'step' : undefined}
                                className={`flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/30 sm:min-h-9 ${isActive ? 'bg-black font-semibold text-white' : 'text-black/70 hover:bg-black/5 hover:text-black'}`}
                            >
                                <StatusIcon status={status} active={isActive} />
                                <span className={`min-w-0 flex-1 truncate ${isHidden ? 'line-through decoration-1 opacity-60' : ''}`}>{label}</span>
                                <span className='sr-only'>, {STATUS_TEXT[status]}{isHidden ? ', hidden from the resume' : ''}</span>
                                {isHidden && !arranging ? <FiEyeOff aria-hidden='true' className='shrink-0 opacity-60' /> : null}
                            </button>

                            {arranging && key !== 'contact' && (
                                <>
                                    <button type='button' className={ICON_BUTTON} disabled={position === 0}
                                        onClick={() => onMove(key, -1)} aria-label={`Move ${label} up`} title='Move up'>
                                        <FiArrowUp aria-hidden='true' />
                                    </button>
                                    <button type='button' className={ICON_BUTTON} disabled={position === orderable.length - 1}
                                        onClick={() => onMove(key, 1)} aria-label={`Move ${label} down`} title='Move down'>
                                        <FiArrowDown aria-hidden='true' />
                                    </button>
                                    <button type='button' className={ICON_BUTTON} onClick={() => onToggleHidden(key)}
                                        aria-pressed={isHidden}
                                        aria-label={isHidden ? `Show ${label} on the resume` : `Hide ${label} from the resume`}
                                        title={isHidden ? 'Show on resume' : 'Hide from resume'}>
                                        {isHidden ? <FiEyeOff aria-hidden='true' /> : <FiEye aria-hidden='true' />}
                                    </button>
                                </>
                            )}
                        </li>
                    )
                })}
            </ol>

            {!arranging && <AddSectionMenu options={addOptions} onAdd={onAdd} />}
        </nav>
    )
}

export default SectionNav
