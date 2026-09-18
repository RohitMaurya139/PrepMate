import { Plus } from 'lucide-react'
import { refKey, updateAt } from '../../model/paths.js'
import { CAPS } from '../../model/schema.js'
import { blankEntry } from '../../model/sections.js'
import AiAssist from '../ai/AiAssist.jsx'
import BulletAssist from '../ai/BulletAssist.jsx'
import BulletEditor from '../fields/BulletEditor.jsx'
import EmptyState from '../fields/EmptyState.jsx'
import EntryCard from '../fields/EntryCard.jsx'
import MonthYearRange from '../fields/MonthYearRange.jsx'
import TextField from '../fields/TextField.jsx'
import { ADD_BUTTON } from '../styles.js'
import { allSkills, applyBulletOption, applyBulletText, joinTitle, listActions } from './sectionHelpers.js'

function PositionsForm({ resume, update, undo, assist, assistCost, bulletCost }) {
    const actions = listActions({ update, undo, section: 'positions', itemName: 'Position' })
    const skills = allSkills(resume).join(', ')

    return (
        <div className='flex flex-col gap-4'>
            {resume.positions.length === 0 && (
                <EmptyState title='No positions added'>
                    Add roles like club lead, fest coordinator or class representative, and what you achieved in them.
                </EmptyState>
            )}

            {resume.positions.map((entry, index) => {
                const ref = { section: 'positions', entryId: entry.id }
                const context = { role: entry.role, company: entry.organisation, skills }

                return (
                    <EntryCard
                        key={entry.id}
                        id={`entry-${entry.id}`}
                        heading={joinTitle(entry.role, entry.organisation) || 'New position'}
                        index={index}
                        count={resume.positions.length}
                        itemName='position'
                        onMoveUp={() => actions.move(entry.id, -1)}
                        onMoveDown={() => actions.move(entry.id, 1)}
                        onRemove={() => actions.remove(entry, index)}
                    >
                        <div className='grid gap-3 sm:grid-cols-2'>
                            <TextField label='Role' value={entry.role} placeholder='Technical Lead'
                                onChange={(role) => actions.patch(entry.id, { role })} />
                            <TextField label='Organisation' value={entry.organisation} placeholder='Coding Club, Pune Institute of Engineering'
                                onChange={(organisation) => actions.patch(entry.id, { organisation })} />
                        </div>

                        <MonthYearRange start={entry.start} end={entry.end} current={entry.current} dateText={entry.dateText}
                            currentLabel='I hold this role now' onChange={(fields) => actions.patch(entry.id, fields)} />

                        <BulletEditor
                            bullets={entry.bullets}
                            undo={undo}
                            placeholder='Led a team of 8 to run 12 web development workshops for 400+ students'
                            hint='What you organised or led, for how many people, and what came of it.'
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

                        {/* Written like work experience: a role, an organisation and what came of it. */}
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

            <button type='button' className={ADD_BUTTON} disabled={resume.positions.length >= CAPS.entries}
                onClick={() => actions.add(blankEntry('positions'))}>
                <Plus size={14} strokeWidth={1.6} aria-hidden='true' /> Add position
            </button>
        </div>
    )
}

export default PositionsForm
