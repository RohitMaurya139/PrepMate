import { useId, useRef } from 'react'
import { FiArrowDown, FiArrowUp, FiPlus, FiTrash2 } from 'react-icons/fi'
import { newId } from '../../model/ids.js'
import { splitBullets } from '../../model/migrate.js'
import { moveById, removeById } from '../../model/paths.js'
import { CAPS } from '../../model/schema.js'
import { ADD_BUTTON, FIELD, HINT, ICON_BUTTON, LABEL } from '../styles.js'

const insertAfter = (list, afterId, items, max) => {
    const at = list.findIndex((item) => item.id === afterId)
    return [...list.slice(0, at + 1), ...items, ...list.slice(at + 1)].slice(0, max)
}

const capitalise = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/**
 * Bullets as separate items: Enter starts a new bullet, Backspace in an empty
 * one removes it, and pasting several lines creates several bullets.
 *
 * `onChange` receives an updater `(bullets) => bullets`, so an edit never
 * overwrites a change that landed in between (an AI suggestion, say).
 * `renderActions(bullet)` adds per-bullet controls under a bullet. `itemName`
 * and `max` fit it to other one-line lists, such as achievements.
 */
function BulletEditor({
    bullets,
    onChange,
    label = 'Bullet points',
    hint,
    placeholder,
    undo,
    renderActions,
    itemName = 'bullet',
    max = CAPS.bullets,
}) {
    const labelId = useId()
    const nodes = useRef(new Map())
    const pendingFocus = useRef(null)
    const Item = capitalise(itemName)

    const bindNode = (id) => (node) => {
        if (!node) {
            nodes.current.delete(id)
            return
        }

        nodes.current.set(id, node)

        if (pendingFocus.current === id) {
            pendingFocus.current = null
            node.focus()
        }
    }

    const focusBullet = (id) => {
        const node = nodes.current.get(id)

        if (node) node.focus()
        else pendingFocus.current = id
    }

    const addAfter = (afterId) => {
        const bullet = { id: newId(), text: '' }
        pendingFocus.current = bullet.id
        onChange((list) => insertAfter(list, afterId, [bullet], max))
    }

    const remove = (bullet, index) => {
        onChange((list) => removeById(list, bullet.id))
        undo?.push(`${Item} removed`, () =>
            onChange((list) => (list.some((item) => item.id === bullet.id) ? list : [...list.slice(0, index), bullet, ...list.slice(index)]))
        )
    }

    const onKeyDown = (event, bullet, index) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            if (bullets.length < max) addAfter(bullet.id)
            return
        }

        if (event.key === 'Backspace' && bullet.text === '' && bullets.length > 1) {
            event.preventDefault()
            const neighbour = bullets[index - 1] ?? bullets[index + 1]
            onChange((list) => removeById(list, bullet.id))
            if (neighbour) focusBullet(neighbour.id)
        }
    }

    const onPaste = (event, bullet) => {
        const lines = splitBullets(event.clipboardData.getData('text'))

        if (lines.length < 2) return

        event.preventDefault()

        const pasted = lines.map((text) => ({ id: newId(), text: text.slice(0, CAPS.bulletChars) }))

        onChange((list) => {
            const withoutBlank = bullet.text.trim() ? list : removeById(list, bullet.id)
            const anchor = bullet.text.trim() ? bullet.id : list[list.findIndex((item) => item.id === bullet.id) - 1]?.id

            return insertAfter(withoutBlank, anchor, pasted, max)
        })
    }

    return (
        <div className='flex min-w-0 flex-col gap-2'>
            <div className='flex items-baseline justify-between gap-2'>
                <span id={labelId} className={LABEL}>{label}</span>
                <span className={HINT}>{bullets.length}/{max}</span>
            </div>
            {hint ? <p className={HINT}>{hint}</p> : null}

            {bullets.length > 0 && (
                <ol aria-labelledby={labelId} className='flex flex-col gap-2'>
                    {bullets.map((bullet, index) => (
                        <li key={bullet.id} className='flex flex-col gap-1.5'>
                            <div className='flex items-start gap-1'>
                                <span aria-hidden='true' className='mt-2.5 w-3 shrink-0 text-center text-black/35'>•</span>
                                <textarea
                                    ref={bindNode(bullet.id)}
                                    id={`bullet-${bullet.id}`}
                                    aria-label={`${Item} ${index + 1} of ${bullets.length}`}
                                    value={bullet.text}
                                    rows={1}
                                    maxLength={CAPS.bulletChars}
                                    placeholder={index === 0 ? placeholder : undefined}
                                    onChange={(event) => {
                                        const text = event.target.value.replace(/\r?\n/g, ' ')
                                        onChange((list) => list.map((item) => (item.id === bullet.id ? { ...item, text } : item)))
                                    }}
                                    onKeyDown={(event) => onKeyDown(event, bullet, index)}
                                    onPaste={(event) => onPaste(event, bullet)}
                                    className={`${FIELD} field-sizing-content min-w-0 flex-1 resize-none leading-6`}
                                />
                                <div className='flex shrink-0 flex-col sm:flex-row'>
                                    <button type='button' className={ICON_BUTTON} disabled={index === 0}
                                        aria-label={`Move ${itemName} ${index + 1} up`} title='Move up'
                                        onClick={() => onChange((list) => moveById(list, bullet.id, -1))}>
                                        <FiArrowUp aria-hidden='true' />
                                    </button>
                                    <button type='button' className={ICON_BUTTON} disabled={index === bullets.length - 1}
                                        aria-label={`Move ${itemName} ${index + 1} down`} title='Move down'
                                        onClick={() => onChange((list) => moveById(list, bullet.id, 1))}>
                                        <FiArrowDown aria-hidden='true' />
                                    </button>
                                    <button type='button' className={`${ICON_BUTTON} hover:text-red-600`}
                                        aria-label={`Remove ${itemName} ${index + 1}`} title='Remove'
                                        onClick={() => remove(bullet, index)}>
                                        <FiTrash2 aria-hidden='true' />
                                    </button>
                                </div>
                            </div>
                            {renderActions ? renderActions(bullet, index) : null}
                        </li>
                    ))}
                </ol>
            )}

            <button type='button' className={ADD_BUTTON} disabled={bullets.length >= max}
                onClick={() => addAfter(bullets[bullets.length - 1]?.id)}>
                <FiPlus aria-hidden='true' /> Add {itemName}
            </button>
        </div>
    )
}

export default BulletEditor
