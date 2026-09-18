import { useId } from 'react'
import { Layers, Plus } from 'lucide-react'
import { newId } from '../../model/ids.js'
import { updateAt } from '../../model/paths.js'
import { CAPS } from '../../model/schema.js'
import { GROUP_LABELS, categoriseSkills } from '../../model/skillCatalog.js'
import EmptyState from '../fields/EmptyState.jsx'
import EntryCard from '../fields/EntryCard.jsx'
import SkillChips from '../fields/SkillChips.jsx'
import TextField from '../fields/TextField.jsx'
import { ADD_BUTTON, BUTTON } from '../styles.js'
import { allSkills, listActions } from './sectionHelpers.js'

function SkillsForm({ resume, update, undo }) {
    const suggestionsId = useId()
    const skills = allSkills(resume)
    const actions = listActions({ update, undo, section: 'skillGroups', itemName: 'Skill group' })

    const setGroup = (id, updater) => update((current) => updateAt(current, { section: 'skillGroups', entryId: id }, updater))

    /** Re-sort every skill under catalogue headings; undo restores the old groups if untouched. */
    const regroup = () => {
        const previous = resume.skillGroups
        const groups = categoriseSkills(skills).map((group) => ({ id: newId(), ...group }))

        update((current) => ({ ...current, skillGroups: groups }))
        undo?.push('Skills sorted into groups', () =>
            update((current) => (current.skillGroups === groups ? { ...current, skillGroups: previous } : current))
        )
    }

    return (
        <div className='flex flex-col gap-4'>
            <datalist id={suggestionsId}>
                {GROUP_LABELS.map((label) => <option key={label} value={label} />)}
            </datalist>

            {resume.skillGroups.length === 0 && (
                <EmptyState title='No skills yet'>
                    Group skills by type, like Languages or Tools. Recruiters and applicant tracking systems scan these lines first.
                </EmptyState>
            )}

            {resume.skillGroups.map((group, index) => (
                <EntryCard
                    key={group.id}
                    id={`entry-${group.id}`}
                    heading={group.label.trim() || 'New skill group'}
                    index={index}
                    count={resume.skillGroups.length}
                    itemName='skill group'
                    onMoveUp={() => actions.move(group.id, -1)}
                    onMoveDown={() => actions.move(group.id, 1)}
                    onRemove={() => actions.remove(group, index)}
                >
                    <TextField label='Group name' value={group.label} list={suggestionsId} maxLength={40}
                        placeholder='Languages' onChange={(label) => setGroup(group.id, (item) => ({ ...item, label }))} />
                    <SkillChips label='Skills' skills={group.skills} allSkills={skills}
                        onChange={(updater) => setGroup(group.id, (item) => ({ ...item, skills: updater(item.skills) }))} />
                </EntryCard>
            ))}

            <div className='flex flex-col gap-2 sm:flex-row'>
                <button type='button' className={ADD_BUTTON} disabled={resume.skillGroups.length >= CAPS.skillGroups}
                    onClick={() => actions.add({ label: resume.skillGroups.length ? '' : 'Languages', skills: [] })}>
                    <Plus size={14} strokeWidth={1.6} aria-hidden='true' /> Add skill group
                </button>
                {skills.length > 1 && (
                    <button type='button' className={`${BUTTON} shrink-0`} onClick={regroup}>
                        <Layers size={14} strokeWidth={1.6} aria-hidden='true' /> Sort into groups
                    </button>
                )}
            </div>
        </div>
    )
}

export default SkillsForm
