import { useState } from 'react'
import { Plus } from 'lucide-react'
import { projectLinks, safeHref } from '../../model/links.js'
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
import { allSkills, applyBulletOption, applyBulletText, listActions } from './sectionHelpers.js'

const BLANK = { name: '', techStack: '', repoUrl: '', liveUrl: '', start: '', end: '', current: false, dateText: '', bullets: [] }

function ProjectsForm({ resume, update, undo, assist, assistCost, bulletCost }) {
    const [touched, setTouched] = useState({})
    const actions = listActions({ update, undo, section: 'projects', itemName: 'Project' })
    const skills = allSkills(resume).join(', ')

    const touch = (key) => () => setTouched((current) => (current[key] ? current : { ...current, [key]: true }))

    return (
        <div className='flex flex-col gap-4'>
            {resume.projects.length === 0 && (
                <EmptyState title='No projects added'>
                    Projects are often a fresher&apos;s strongest section. Add college, hackathon or personal projects you built.
                </EmptyState>
            )}

            {resume.projects.map((project, index) => {
                const ref = { section: 'projects', entryId: project.id }
                const repoIssue = project.repoUrl.trim() && !projectLinks({ repoUrl: project.repoUrl }).length
                const liveIssue = project.liveUrl.trim() && !safeHref(project.liveUrl)

                return (
                    <EntryCard
                        key={project.id}
                        id={`entry-${project.id}`}
                        heading={project.name.trim() || 'New project'}
                        index={index}
                        count={resume.projects.length}
                        itemName='project'
                        onMoveUp={() => actions.move(project.id, -1)}
                        onMoveDown={() => actions.move(project.id, 1)}
                        onRemove={() => actions.remove(project, index)}
                    >
                        <div className='grid gap-3 sm:grid-cols-2'>
                            <TextField label='Project name' value={project.name} placeholder='InterviewIQ'
                                onChange={(name) => actions.patch(project.id, { name })} />
                            <TextField label='Tech stack' value={project.techStack} placeholder='React, Node.js, MongoDB'
                                onChange={(techStack) => actions.patch(project.id, { techStack })} />
                            <TextField label='Code repository' inputMode='url' value={project.repoUrl}
                                placeholder='github.com/priyasharma/interviewiq'
                                onChange={(repoUrl) => actions.patch(project.id, { repoUrl })} onBlur={touch(`${project.id}:repo`)}
                                issue={touched[`${project.id}:repo`] && repoIssue ? 'Enter a repository link, like github.com/your-name/project.' : undefined} />
                            <TextField label='Live link (optional)' inputMode='url' value={project.liveUrl}
                                placeholder='interviewiq.app'
                                onChange={(liveUrl) => actions.patch(project.id, { liveUrl })} onBlur={touch(`${project.id}:live`)}
                                issue={touched[`${project.id}:live`] && liveIssue ? 'Enter a web address, like your-project.vercel.app.' : undefined} />
                        </div>

                        <MonthYearRange start={project.start} end={project.end} current={project.current} dateText={project.dateText}
                            currentLabel='Still working on it' onChange={(fields) => actions.patch(project.id, fields)} />

                        <BulletEditor
                            bullets={project.bullets}
                            undo={undo}
                            placeholder='Built an AI mock interview platform with voice answers and instant feedback'
                            hint='Say what you built, how, and what it achieved. Dates are optional for projects.'
                            onChange={(updater) => update((current) => updateAt(current, ref, (item) => ({ ...item, bullets: updater(item.bullets) })))}
                            renderActions={(bullet, bulletIndex) => (
                                <BulletAssist
                                    assist={assist}
                                    target={{ ...ref, bulletId: bullet.id }}
                                    index={bulletIndex}
                                    text={bullet.text}
                                    targetRole={resume.targetRole}
                                    context={{ projectName: project.name, techStack: project.techStack, skills }}
                                    cost={bulletCost}
                                    onApply={(text) => applyBulletOption({ resume, update, undo, ref: { ...ref, bulletId: bullet.id }, text })}
                                />
                            )}
                        />

                        <AiAssist
                            assist={assist}
                            assistKey={refKey(ref)}
                            section='project'
                            text={project.bullets.map((bullet) => bullet.text).join('\n')}
                            targetRole={resume.targetRole}
                            context={{ projectNames: project.name, techStack: project.techStack, skills }}
                            cost={assistCost}
                            onApply={(text) => applyBulletText({ resume, update, undo, ref, text })}
                        />
                    </EntryCard>
                )
            })}

            <button type='button' className={ADD_BUTTON} disabled={resume.projects.length >= CAPS.entries}
                onClick={() => actions.add(BLANK)}>
                <Plus size={14} strokeWidth={1.6} aria-hidden='true' /> Add project
            </button>
        </div>
    )
}

export default ProjectsForm
