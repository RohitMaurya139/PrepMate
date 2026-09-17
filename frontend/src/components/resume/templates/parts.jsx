import { contactItems } from '../model/links.js'

const PROFILE_KINDS = new Set(['linkedin', 'github', 'link'])

/**
 * One row of contact items. The separator stays on the item before it, so if
 * a row ever wraps, the break comes after a "|" and never starts a line with one.
 */
function ContactRow({ items }) {
    return (
        <span className='rt-contact-row'>
            {items.map((item, index) => (
                <span key={`${item.kind}-${index}`}>
                    <span className='rt-contact-item'>
                        {item.href ? <a href={item.href}>{item.text}</a> : item.text}
                        {index < items.length - 1 ? <span className='rt-contact-sep' aria-hidden='true'>|</span> : null}
                    </span>
                    {index < items.length - 1 ? ' ' : null}
                </span>
            ))}
        </span>
    )
}

/**
 * Email, phone and city on one row; LinkedIn, GitHub and other links on the
 * next. Each link is clickable in the PDF.
 */
export function ContactLine({ contact }) {
    const items = contactItems(contact)

    if (!items.length) return null

    const details = items.filter((item) => !PROFILE_KINDS.has(item.kind))
    const profiles = items.filter((item) => PROFILE_KINDS.has(item.kind))

    return (
        <p className='rt-contact'>
            {details.length ? <ContactRow items={details} /> : null}
            {profiles.length ? <ContactRow items={profiles} /> : null}
        </p>
    )
}

export function Section({ title, children }) {
    return (
        <section className='rt-section'>
            <h2 className='rt-section-title'>{title}</h2>
            {children}
        </section>
    )
}

/** A line with content on the left and, optionally, a date or detail on the right. */
export function EntryRow({ left, right, className = 'rt-entry-head' }) {
    if (!left && !right) return null

    return (
        <div className={className}>
            <span className='rt-entry-left'>{left}</span>
            {right ? <span className='rt-entry-right'>{right}</span> : null}
        </div>
    )
}

export function Bullets({ items }) {
    const lines = items.filter((item) => item.text.trim())

    if (!lines.length) return null

    return (
        <ul className='rt-bullets'>
            {lines.map((item) => <li key={item.id}>{item.text.trim()}</li>)}
        </ul>
    )
}

export function LinkList({ links }) {
    return links.map((link, index) => (
        <span key={link.kind}>
            {index > 0 ? ' | ' : ''}
            <a href={link.href}>{link.text}</a>
        </span>
    ))
}
