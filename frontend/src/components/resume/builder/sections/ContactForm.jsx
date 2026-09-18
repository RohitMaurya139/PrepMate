import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { newId } from '../../model/ids.js'
import { CAPS } from '../../model/schema.js'
import { contactIssues } from '../../model/validation.js'
import TextField from '../fields/TextField.jsx'
import { ADD_BUTTON, HINT, ICON_BUTTON } from '../styles.js'

function ContactForm({ resume, update, undo }) {
    const { contact } = resume
    // Issues show once a field has been left, not while the user is still typing.
    const [touched, setTouched] = useState({})
    const issues = contactIssues(contact)

    const touch = (field) => () => setTouched((current) => (current[field] ? current : { ...current, [field]: true }))
    const issueFor = (field, message) => (touched[field] ? message : undefined)

    const setField = (field) => (value) =>
        update((current) => ({ ...current, contact: { ...current.contact, [field]: value } }))

    const setLinks = (updater) =>
        update((current) => ({ ...current, contact: { ...current.contact, links: updater(current.contact.links) } }))

    const setLink = (id, field) => (value) =>
        setLinks((links) => links.map((link) => (link.id === id ? { ...link, [field]: value } : link)))

    const removeLink = (link, index) => {
        setLinks((links) => links.filter((item) => item.id !== link.id))
        undo?.push('Link removed', () =>
            setLinks((links) => (links.some((item) => item.id === link.id) ? links : [...links.slice(0, index), link, ...links.slice(index)]))
        )
    }

    return (
        <div className='flex flex-col gap-5'>
            <div className='grid gap-3 sm:grid-cols-2'>
                <TextField label='Full name' value={contact.name} onChange={setField('name')} autoComplete='name'
                    placeholder='Priya Sharma' className='sm:col-span-2' />
                <TextField label='Email' type='email' inputMode='email' autoComplete='email' value={contact.email}
                    onChange={setField('email')} onBlur={touch('email')} issue={issueFor('email', issues.email)}
                    placeholder='priya.sharma@gmail.com' />
                <TextField label='Phone' type='tel' autoComplete='tel' value={contact.phone}
                    onChange={setField('phone')} onBlur={touch('phone')} issue={issueFor('phone', issues.phone)}
                    placeholder='+91 98765 43210' />
                <TextField label='City' autoComplete='address-level2' value={contact.location}
                    onChange={setField('location')} placeholder='Pune, Maharashtra' />
                <TextField label='Target role' value={resume.targetRole}
                    onChange={(targetRole) => update((current) => ({ ...current, targetRole }))}
                    placeholder='Backend Developer' hint='Helps the AI tailor its suggestions. Not printed.' />
                <TextField label='LinkedIn' inputMode='url' value={contact.linkedin} onChange={setField('linkedin')}
                    onBlur={touch('linkedin')} issue={issueFor('linkedin', issues.linkedin)}
                    placeholder='linkedin.com/in/priya-sharma' />
                <TextField label='GitHub' inputMode='url' value={contact.github} onChange={setField('github')}
                    onBlur={touch('github')} issue={issueFor('github', issues.github)}
                    placeholder='github.com/priyasharma' />
            </div>

            <div className='flex flex-col gap-3'>
                <div>
                    <h3 className='m-0 text-[11px] font-normal uppercase tracking-[0.08em] text-[var(--text-65)]'>Other links</h3>
                    <p className={HINT}>A portfolio, LeetCode, Codeforces or Kaggle profile. Up to {CAPS.extraLinks}.</p>
                </div>

                {contact.links.map((link, index) => (
                    <div key={link.id} className='grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]'>
                        <TextField label={`Link ${index + 1} name`} value={link.label} onChange={setLink(link.id, 'label')}
                            placeholder='Portfolio' maxLength={40} />
                        <TextField label={`Link ${index + 1} address`} inputMode='url' value={link.url}
                            onChange={setLink(link.id, 'url')} onBlur={touch(`link:${link.id}`)}
                            issue={issueFor(`link:${link.id}`, issues.links?.[link.id])} placeholder='priya.dev' />
                        <button type='button' onClick={() => removeLink(link, index)} className={`${ICON_BUTTON} self-end sm:mb-1`}
                            aria-label={`Remove link ${index + 1}`} title='Remove'>
                            <Trash2 size={14} strokeWidth={1.6} aria-hidden='true' />
                        </button>
                    </div>
                ))}

                <button type='button' className={ADD_BUTTON} disabled={contact.links.length >= CAPS.extraLinks}
                    onClick={() => setLinks((links) => [...links, { id: newId(), label: '', url: '' }])}>
                    <Plus size={14} strokeWidth={1.6} aria-hidden='true' /> Add a link
                </button>
            </div>
        </div>
    )
}

export default ContactForm
