import { useId } from 'react'
import { Plus } from 'lucide-react'
import { CAPS } from '../../model/schema.js'
import EmptyState from '../fields/EmptyState.jsx'
import EntryCard from '../fields/EntryCard.jsx'
import MonthYearRange from '../fields/MonthYearRange.jsx'
import TextField from '../fields/TextField.jsx'
import { ADD_BUTTON, FIELD, LABEL } from '../styles.js'
import { joinTitle, listActions } from './sectionHelpers.js'

const BLANK = {
    institution: '', degree: '', field: '', location: '',
    start: '', end: '', current: false, dateText: '', scoreType: 'cgpa', score: '',
}

const DEGREES = [
    'B.Tech', 'B.E.', 'B.Sc', 'BCA', 'B.Com', 'BBA', 'M.Tech', 'M.E.', 'M.Sc', 'MCA', 'MBA', 'Diploma',
    'Class XII (CBSE)', 'Class XII (ICSE)', 'Class XII (State Board)', 'Class X (CBSE)', 'Class X (ICSE)', 'Class X (State Board)',
]

function EducationForm({ resume, update, undo }) {
    const degreesId = useId()
    const actions = listActions({ update, undo, section: 'education', itemName: 'Education' })

    return (
        <div className='flex flex-col gap-4'>
            <datalist id={degreesId}>
                {DEGREES.map((degree) => <option key={degree} value={degree} />)}
            </datalist>

            {resume.education.length === 0 && (
                <EmptyState title='No education added'>
                    Add your degree first. Many campus recruiters also ask for Class XII and Class X results.
                </EmptyState>
            )}

            {resume.education.map((entry, index) => (
                <EntryCard
                    key={entry.id}
                    id={`entry-${entry.id}`}
                    heading={joinTitle(entry.degree, entry.institution) || 'New education'}
                    index={index}
                    count={resume.education.length}
                    itemName='education'
                    onMoveUp={() => actions.move(entry.id, -1)}
                    onMoveDown={() => actions.move(entry.id, 1)}
                    onRemove={() => actions.remove(entry, index)}
                >
                    <div className='grid gap-3 sm:grid-cols-2'>
                        <TextField label='College or school' value={entry.institution} placeholder='Pune Institute of Engineering'
                            onChange={(institution) => actions.patch(entry.id, { institution })} className='sm:col-span-2' />
                        <TextField label='Degree or class' value={entry.degree} list={degreesId} placeholder='B.Tech'
                            onChange={(degree) => actions.patch(entry.id, { degree })} />
                        <TextField label='Field of study' value={entry.field} placeholder='Computer Science and Engineering'
                            onChange={(field) => actions.patch(entry.id, { field })} />
                        <TextField label='City' value={entry.location} placeholder='Pune'
                            onChange={(location) => actions.patch(entry.id, { location })} />

                        <ScoreFields entry={entry} onChange={(fields) => actions.patch(entry.id, fields)} />
                    </div>

                    <MonthYearRange start={entry.start} end={entry.end} current={entry.current} dateText={entry.dateText}
                        currentLabel='Currently studying' expectedEnd onChange={(fields) => actions.patch(entry.id, fields)} />
                </EntryCard>
            ))}

            <button type='button' className={ADD_BUTTON} disabled={resume.education.length >= CAPS.entries}
                onClick={() => actions.add(BLANK)}>
                <Plus size={14} strokeWidth={1.6} aria-hidden='true' /> Add education
            </button>
        </div>
    )
}

function ScoreFields({ entry, onChange }) {
    const id = useId()

    return (
        <div className='flex min-w-0 flex-col gap-1.5'>
            <span id={`${id}-label`} className={LABEL}>Result</span>
            <div role='group' aria-labelledby={`${id}-label`} className='grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2'>
                <select aria-label='Result type' value={entry.scoreType}
                    onChange={(event) => onChange({ scoreType: event.target.value })} className={FIELD}>
                    <option value='cgpa'>CGPA /10</option>
                    <option value='percentage'>Percent</option>
                    <option value=''>Other</option>
                </select>
                <input aria-label='Result' inputMode='decimal' value={entry.score} maxLength={20}
                    placeholder={entry.scoreType === 'percentage' ? '91' : '8.4'}
                    onChange={(event) => onChange({ score: event.target.value })} className={FIELD} />
            </div>
        </div>
    )
}

export default EducationForm
