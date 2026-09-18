import { useState } from 'react'
import { Plus } from 'lucide-react'
import { safeHref } from '../../model/links.js'
import { CAPS } from '../../model/schema.js'
import { blankEntry } from '../../model/sections.js'
import DateSelect from '../fields/DateSelect.jsx'
import EmptyState from '../fields/EmptyState.jsx'
import EntryCard from '../fields/EntryCard.jsx'
import TextField from '../fields/TextField.jsx'
import { ADD_BUTTON } from '../styles.js'
import { joinTitle, listActions } from './sectionHelpers.js'

function CertificationsForm({ resume, update, undo }) {
    const [touched, setTouched] = useState({})
    const actions = listActions({ update, undo, section: 'certifications', itemName: 'Certification' })

    const touch = (id) => () => setTouched((current) => (current[id] ? current : { ...current, [id]: true }))

    return (
        <div className='flex flex-col gap-4'>
            {resume.certifications.length === 0 && (
                <EmptyState title='No certifications added'>
                    Add certificates from courses and exams you have passed, like AWS Cloud Practitioner or an NPTEL course.
                </EmptyState>
            )}

            {resume.certifications.map((certification, index) => {
                const linkIssue = certification.link.trim() && !safeHref(certification.link)

                return (
                    <EntryCard
                        key={certification.id}
                        id={`entry-${certification.id}`}
                        heading={joinTitle(certification.name, certification.issuer) || 'New certification'}
                        index={index}
                        count={resume.certifications.length}
                        itemName='certification'
                        onMoveUp={() => actions.move(certification.id, -1)}
                        onMoveDown={() => actions.move(certification.id, 1)}
                        onRemove={() => actions.remove(certification, index)}
                    >
                        <div className='grid gap-3 sm:grid-cols-2'>
                            <TextField label='Certification name' value={certification.name} placeholder='AWS Certified Cloud Practitioner'
                                onChange={(name) => actions.patch(certification.id, { name })} className='sm:col-span-2' />
                            <TextField label='Issued by' value={certification.issuer} placeholder='Amazon Web Services'
                                onChange={(issuer) => actions.patch(certification.id, { issuer })} />
                            <DateSelect legend='Issued' value={certification.date}
                                onChange={(date) => actions.patch(certification.id, { date })} />
                            <TextField label='Credential link (optional)' inputMode='url' value={certification.link}
                                placeholder='credly.com/badges/your-badge'
                                onChange={(link) => actions.patch(certification.id, { link })} onBlur={touch(certification.id)}
                                issue={touched[certification.id] && linkIssue ? 'Enter a web address, like credly.com/badges/your-badge.' : undefined}
                                className='sm:col-span-2' />
                        </div>
                    </EntryCard>
                )
            })}

            <button type='button' className={ADD_BUTTON} disabled={resume.certifications.length >= CAPS.entries}
                onClick={() => actions.add(blankEntry('certifications'))}>
                <Plus size={14} strokeWidth={1.6} aria-hidden='true' /> Add certification
            </button>
        </div>
    )
}

export default CertificationsForm
