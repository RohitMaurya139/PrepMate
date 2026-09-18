import { Plus } from 'lucide-react'
import { refKey, updateAt } from '../../model/paths.js'
import { CAPS } from '../../model/schema.js'
import AiAssist from '../ai/AiAssist.jsx'
import BulletAssist from '../ai/BulletAssist.jsx'
import BulletEditor from '../fields/BulletEditor.jsx'
import EmptyState from '../fields/EmptyState.jsx'
import EntryCard from '../fields/EntryCard.jsx'
import MonthYearRange from '../fields/MonthYearRange.jsx'
import TextField from '../fields/TextField.jsx'
import { ADD_BUTTON } from '../styles.js'
import { allSkills, applyBulletOption, applyBulletText, joinTitle, listActions } from './sectionHelpers.js'

const BLANK = { role: '', company: '', location: '', start: '', end: '', current: false, dateText: '', bullets: [] }

function ExperienceForm({ resume, update, undo, assist, assistCost, bulletCost }) {
    const actions = listActions({ update, undo, section: 'experience', itemName: 'Experience' })
    const skills = allSkills(resume).join(', ')

    return (
        <div className='flex flex-col gap-4'>
            {resume.experience.length === 0 && (
                <EmptyState title='No experience added'>
                    Add internships, part-time work or freelance projects. No experience yet? Skip this section: projects count too.
                </EmptyState>
            )}

            {resume.experience.map((entry, index) => {
                const ref = { section: 'experience', entryId: entry.id }
                const context = { role: entry.role, company: entry.company, skills }

                return (
                    <EntryCard
                        key={entry.id}
                        id={`entry-${entry.id}`}
                        heading={joinTitle(entry.role, entry.company) || 'New experience'}
                        index={index}
                        count={resume.experience.length}
                        itemName='experience'
                        onMoveUp={() => actions.move(entry.id, -1)}
                        onMoveDown={() => actions.move(entry.id, 1)}
                        onRemove={() => actions.remove(entry, index)}
                    >
                        <div className='grid gap-3 sm:grid-cols-2'>
                            <TextField label='Role' value={entry.role} placeholder='Software Development Intern'
                                onChange={(role) => actions.patch(entry.id, { role })} />
                            <TextField label='Company' value={entry.company} placeholder='Acme Technologies'
                                onChange={(company) => actions.patch(entry.id, { company })} />
                            <TextField label='Location' value={entry.location} placeholder='Pune, or Remote'
                                onChange={(location) => actions.patch(entry.id, { location })} className='sm:col-span-2' />
                        </div>

                        <MonthYearRange start={entry.start} end={entry.end} current={entry.current} dateText={entry.dateText}
                            onChange={(fields) => actions.patch(entry.id, fields)} />

                        <BulletEditor
                            bullets={entry.bullets}
                            undo={undo}
                            placeholder='Built 12 REST API endpoints in Node.js for the order management module'
                            hint='Start each bullet with an action verb, and say what changed because of your work.'
                            onChange={(updater) => update((current) => updateAt(current, ref, (item) => ({ ...item, bullets: updater(item.bullets) })))}
                            renderActions={(bullet, bulletIndex) => (
                                <BulletAssist
                                    assist={assist}
                                    target={{ ...ref, bulletId: bullet.id }}
                                    index={bulletIndex}
                                    text={bullet.text}
                                    targetRole={resume.targetRole}
                                    context={context}
                                    cost={bulletCost}
                                    onApply={(text) => applyBulletOption({ resume, update, undo, ref: { ...ref, bulletId: bullet.id }, text })}
                                />
                            )}
                        />

                        <AiAssist
                            assist={assist}
                            assistKey={refKey(ref)}
                            section='experience'
                            text={entry.bullets.map((bullet) => bullet.text).join('\n')}
                            targetRole={resume.targetRole}
                            context={context}
                            cost={assistCost}
                            onApply={(text) => applyBulletText({ resume, update, undo, ref, text })}
                        />
                    </EntryCard>
                )
            })}

            <button type='button' className={ADD_BUTTON} disabled={resume.experience.length >= CAPS.entries}
                onClick={() => actions.add(BLANK)}>
                <Plus size={14} strokeWidth={1.6} aria-hidden='true' /> Add experience
            </button>
        </div>
    )
}

export default ExperienceForm
