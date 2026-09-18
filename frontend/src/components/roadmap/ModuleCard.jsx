import { BookOpen, Video } from 'lucide-react'
import { button } from '../controls'

/**
 * One module of the roadmap, as a ruled row: the numeral and its length, the
 * title with its description and resources, and the difficulty as a chip.
 *
 * It was an accordion, with the description hidden behind a click; it is
 * always open now. Difficulty used to be a colour (emerald, violet, red — the
 * difficultyColor map); it is a ramp step plus the word.
 */
const DIFFICULTY_CHIP = {
    Easy: "border-[var(--color-divider)] text-[var(--text-70)]",
    Medium: "border-[var(--color-accent-400)] text-[var(--color-accent-800)]",
    Hard: "border-[var(--color-accent-600)] text-[var(--color-accent-900)]",
}

/** "redis.io" from a documentation URL, so the button says where it goes. */
const siteOf = (href) => {
    try {
        return new URL(href).hostname.replace(/^www\./, "")
    } catch {
        return ""
    }
}

/**
 * A resource link. Renders nothing when the URL is missing -- an <a> with an
 * empty href navigates to the current page, which looked like the app
 * reloading itself when the model returned no link for a module.
 */
function ResourceLink({ href, Icon, label }) {
    if (!href) return null

    return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={button("secondary", "xs")}>
            <Icon size={13} strokeWidth={1.6} aria-hidden="true" /> {label}
        </a>
    )
}

function ModuleCard({ mod, index }) {
    const hasResources = Boolean(mod.youtube || mod.article)
    const site = siteOf(mod.article)

    return (
        <li className='grid grid-cols-[48px_minmax(0,1fr)] items-start gap-x-[var(--space-3)] gap-y-[var(--space-2)] border-b border-[var(--color-divider)] px-[var(--space-2)] py-[var(--space-4)] hover:bg-[color-mix(in_srgb,var(--color-surface)_45%,transparent)] sm:grid-cols-[64px_minmax(0,1fr)_auto] sm:px-[var(--space-3)]'>
            <div className='text-center'>
                <p className='tnum m-0 font-display text-[24px] leading-none text-[var(--color-accent)]'>{String(index + 1).padStart(2, "0")}</p>
                <p className='tnum m-0 mt-[6px] text-[11px] text-[var(--text-55)]'>{mod.duration}</p>
            </div>

            <div className='min-w-0'>
                <h3 className='m-0 mb-[6px] text-[19px] font-semibold leading-[1.3]'>{mod.title}</h3>
                {mod.description && (
                    <p className='m-0 mb-[var(--space-3)] max-w-[60ch] text-[14px] leading-[1.7] text-[var(--text-70)]'>{mod.description}</p>
                )}
                <div className='flex flex-wrap gap-[var(--space-2)]'>
                    <ResourceLink href={mod.youtube} Icon={Video} label="Watch tutorial" />
                    <ResourceLink href={mod.article} Icon={BookOpen} label={site ? `Read on ${site}` : "Read the documentation"} />
                    {!hasResources && <span className='text-[12px] text-[var(--text-55)]'>No linked resources for this module.</span>}
                </div>
            </div>

            {mod.difficulty && (
                <span
                    className={`col-start-2 justify-self-start whitespace-nowrap rounded-[2px] border px-[7px] py-[2px] text-[10px] uppercase tracking-[0.1em] sm:col-start-auto sm:justify-self-end ${
                        DIFFICULTY_CHIP[mod.difficulty] ?? DIFFICULTY_CHIP.Easy
                    }`}
                >
                    {mod.difficulty}
                </span>
            )}
        </li>
    )
}

export default ModuleCard
