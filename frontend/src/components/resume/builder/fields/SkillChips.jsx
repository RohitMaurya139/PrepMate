import { useId, useState } from 'react'
import { X } from 'lucide-react'
import { CAPS } from '../../model/schema.js'
import { suggestSkills } from '../../model/skillCatalog.js'
import { HINT, LABEL } from '../styles.js'

/**
 * Skills as removable chips with autocomplete.
 *
 * Enter or a comma adds what was typed, pasting "React, Node.js" adds both,
 * and Backspace in the empty input removes the last chip. Casing is kept
 * exactly as typed, and a skill already in any group is not added twice.
 * `onChange` receives an updater `(skills) => skills`.
 */
function SkillChips({ label, skills, allSkills, onChange }) {
    const id = useId()
    const [query, setQuery] = useState('')
    const [open, setOpen] = useState(false)
    const [highlight, setHighlight] = useState(-1)

    const full = allSkills.length >= CAPS.skills
    const suggestions = open && query.trim() ? suggestSkills(query, allSkills, 6) : []
    const activeOption = highlight >= 0 && highlight < suggestions.length ? highlight : -1

    const add = (raw) => {
        const taken = new Set(allSkills.map((skill) => skill.toLowerCase()))
        const fresh = []

        for (const piece of raw.split(',')) {
            const skill = piece.trim().slice(0, CAPS.skillChars)
            const key = skill.toLowerCase()

            if (skill && !taken.has(key)) {
                taken.add(key)
                fresh.push(skill)
            }
        }

        const room = CAPS.skills - allSkills.length

        if (fresh.length && room > 0) onChange((list) => [...list, ...fresh.slice(0, room)])

        setQuery('')
        setHighlight(-1)
    }

    const onKeyDown = (event) => {
        if (event.key === 'ArrowDown' && suggestions.length) {
            event.preventDefault()
            setHighlight((activeOption + 1) % suggestions.length)
        } else if (event.key === 'ArrowUp' && suggestions.length) {
            event.preventDefault()
            setHighlight(activeOption <= 0 ? suggestions.length - 1 : activeOption - 1)
        } else if (event.key === 'Enter' || event.key === ',') {
            if (!query.trim() && activeOption < 0) return
            event.preventDefault()
            add(activeOption >= 0 ? suggestions[activeOption] : query)
        } else if (event.key === 'Escape') {
            setOpen(false)
            setHighlight(-1)
        } else if (event.key === 'Backspace' && !query && skills.length) {
            onChange((list) => list.slice(0, -1))
        }
    }

    return (
        <div className='relative flex min-w-0 flex-col gap-[6px]'>
            <label htmlFor={`${id}-input`} className={LABEL}>{label}</label>

            <div className='flex min-h-11 flex-wrap items-center gap-[6px] rounded-[4px] border border-[var(--color-divider)] px-[var(--space-2)] py-[6px] hover:border-[color-mix(in_srgb,var(--color-text)_45%,transparent)] focus-within:border-[var(--color-accent)]'>
                {skills.map((skill) => (
                    <span key={skill} className='inline-flex items-center gap-[2px] rounded-[2px] border border-[var(--color-divider)] py-[1px] pl-[7px] pr-[2px] text-[13px]'>
                        {skill}
                        <button type='button' onClick={() => onChange((list) => list.filter((item) => item !== skill))}
                            aria-label={`Remove ${skill}`}
                            className='inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[2px] text-[var(--text-55)] hover:bg-[color-mix(in_srgb,var(--color-text)_8%,transparent)] hover:text-[var(--color-text)] sm:h-6 sm:w-6'>
                            <X strokeWidth={1.6} size={13} aria-hidden='true' />
                        </button>
                    </span>
                ))}

                <input
                    id={`${id}-input`}
                    role='combobox'
                    aria-expanded={suggestions.length > 0}
                    aria-controls={`${id}-list`}
                    aria-autocomplete='list'
                    aria-activedescendant={activeOption >= 0 ? `${id}-option-${activeOption}` : undefined}
                    value={query}
                    disabled={full}
                    placeholder={full ? 'Skill limit reached' : skills.length ? 'Add a skill' : 'Type a skill, then press Enter'}
                    onChange={(event) => {
                        setQuery(event.target.value)
                        setOpen(true)
                        setHighlight(-1)
                    }}
                    onKeyDown={onKeyDown}
                    onBlur={() => {
                        if (query.trim()) add(query)
                        setOpen(false)
                    }}
                    className='min-h-9 min-w-32 flex-1 bg-transparent px-[4px] text-base text-[var(--color-text)] caret-[var(--color-accent)] outline-none placeholder:text-[var(--text-50)] sm:min-h-7 sm:text-[14px]'
                />
            </div>

            {suggestions.length > 0 && (
                <ul id={`${id}-list`} role='listbox' aria-label={`${label} suggestions`}
                    className='absolute left-0 right-0 top-full z-10 m-0 mt-[4px] list-none overflow-hidden rounded-[4px] border border-[var(--color-divider)] bg-[var(--color-paper)] p-0 py-[4px] shadow-[var(--shadow-md)]'>
                    {suggestions.map((skill, index) => (
                        <li
                            key={skill}
                            id={`${id}-option-${index}`}
                            role='option'
                            aria-selected={index === activeOption}
                            onMouseDown={(event) => {
                                event.preventDefault()
                                add(skill)
                            }}
                            className={`cursor-pointer px-[var(--space-3)] py-[var(--space-2)] text-[14px] ${index === activeOption ? 'bg-[color-mix(in_srgb,var(--color-accent)_12%,transparent)] text-[var(--color-accent-800)] shadow-[inset_2px_0_0_var(--color-accent)]' : 'hover:bg-[var(--surface-55)]'}`}
                        >
                            {skill}
                        </li>
                    ))}
                </ul>
            )}

            <p className={HINT}>Press Enter or a comma after each skill. Paste a comma-separated list to add several at once.</p>
        </div>
    )
}

export default SkillChips
