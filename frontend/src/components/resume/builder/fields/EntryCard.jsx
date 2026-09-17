import { FiArrowDown, FiArrowUp, FiTrash2 } from 'react-icons/fi'
import { ICON_BUTTON } from '../styles.js'

/**
 * One entry (a job, a project, a degree) with move and remove controls.
 * `id` lets a review issue's "Go to" focus the card.
 */
function EntryCard({ id, heading, index, count, itemName, onMoveUp, onMoveDown, onRemove, children }) {
    const position = `${itemName} ${index + 1}`

    return (
        <section id={id} tabIndex={id ? -1 : undefined} aria-label={heading}
            className='rounded-xl border border-black/10 bg-[#FAFAFA] p-3 outline-none focus:ring-2 focus:ring-violet-400 sm:p-4'>
            <div className='mb-3 flex items-center justify-between gap-2'>
                <h3 className='min-w-0 truncate text-sm font-semibold text-[#0A0A0A]' title={heading}>{heading}</h3>
                <div className='flex shrink-0 items-center'>
                    <button type='button' onClick={onMoveUp} disabled={index === 0} className={ICON_BUTTON}
                        aria-label={`Move ${position} up`} title='Move up'>
                        <FiArrowUp aria-hidden='true' />
                    </button>
                    <button type='button' onClick={onMoveDown} disabled={index === count - 1} className={ICON_BUTTON}
                        aria-label={`Move ${position} down`} title='Move down'>
                        <FiArrowDown aria-hidden='true' />
                    </button>
                    <button type='button' onClick={onRemove} className={`${ICON_BUTTON} hover:text-red-600`}
                        aria-label={`Remove ${position}`} title='Remove'>
                        <FiTrash2 aria-hidden='true' />
                    </button>
                </div>
            </div>
            <div className='flex flex-col gap-4'>{children}</div>
        </section>
    )
}

export default EntryCard
