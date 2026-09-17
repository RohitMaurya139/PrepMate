import { useId, useState } from 'react'
import { FiX } from 'react-icons/fi'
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
        <div className='relative flex min-w-0 flex-col gap-1.5'>
            <label htmlFor={`${id}-input`} className={LABEL}>{label}</label>

            <div className='flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border border-black/20 bg-white px-2 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors focus-within:border-black/70 focus-within:ring-2 focus-within:ring-black/10'>
                {skills.map((skill) => (
                    <span key={skill} className='inline-flex items-center gap-0.5 rounded-md bg-black/[0.06] py-0.5 pl-2 pr-0.5 text-sm text-[#0A0A0A]'>
                        {skill}
                        <button type='button' onClick={() => onChange((list) => list.filter((item) => item !== skill))}
                            aria-label={`Remove ${skill}`}
                            className='inline-flex h-8 w-8 items-center justify-center rounded text-black/45 transition hover:bg-black/10 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/30 sm:h-6 sm:w-6'>
                            <FiX size={13} aria-hidden='true' />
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
                    className='min-h-9 min-w-32 flex-1 bg-transparent px-1 text-base text-[#0A0A0A] outline-none placeholder:text-black/35 sm:min-h-7 sm:text-sm'
                />
            </div>

            {suggestions.length > 0 && (
                <ul id={`${id}-list`} role='listbox' aria-label={`${label} suggestions`}
                    className='absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-lg border border-black/10 bg-white py-1 shadow-lg'>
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
                            className={`cursor-pointer px-3 py-2 text-sm ${index === activeOption ? 'bg-black text-white' : 'text-black/80 hover:bg-black/5'}`}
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
