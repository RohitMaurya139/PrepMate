import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { DANGER_ICON, ICON_BUTTON } from '../styles.js'

/**
 * One entry (a job, a project, a degree) with move and remove controls.
 * `id` lets a review issue's "Go to" focus the card.
 */
function EntryCard({ id, heading, index, count, itemName, onMoveUp, onMoveDown, onRemove, children }) {
    const position = `${itemName} ${index + 1}`

    return (
        <section id={id} tabIndex={id ? -1 : undefined} aria-label={heading}
            className='rounded-[4px] border border-[var(--color-divider)] p-[var(--space-3)] outline-offset-2 focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] sm:p-[var(--space-4)]'>
            <div className='mb-[var(--space-3)] flex items-center justify-between gap-[var(--space-2)]'>
                <div className='min-w-0'>
                    <p className='m-0 text-[11px] uppercase tracking-[0.08em] text-[var(--text-55)]'>
                        {itemName} {index + 1} of {count}
                    </p>
                    <h3 className='m-0 truncate font-display text-[15px] font-semibold' title={heading}>{heading}</h3>
                </div>
                <div className='flex shrink-0 items-center gap-[4px]'>
                    <button type='button' onClick={onMoveUp} disabled={index === 0} className={ICON_BUTTON}
                        aria-label={`Move ${position} up`} title='Move up'>
                        <ArrowUp size={14} strokeWidth={1.6} aria-hidden='true' />
                    </button>
                    <button type='button' onClick={onMoveDown} disabled={index === count - 1} className={ICON_BUTTON}
                        aria-label={`Move ${position} down`} title='Move down'>
                        <ArrowDown size={14} strokeWidth={1.6} aria-hidden='true' />
                    </button>
                    <button type='button' onClick={onRemove} className={`${ICON_BUTTON} ${DANGER_ICON}`}
                        aria-label={`Remove ${position}`} title='Remove'>
                        <Trash2 size={14} strokeWidth={1.6} aria-hidden='true' />
                    </button>
                </div>
            </div>
            <div className='flex flex-col gap-[var(--space-4)]'>{children}</div>
        </section>
    )
}

export default EntryCard
