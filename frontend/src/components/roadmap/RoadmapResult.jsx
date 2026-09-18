import { formatLongDay } from '../scorer/reportView'
import { button } from '../controls'
import ModuleCard from './ModuleCard'

/**
 * The paragraph above the modules, built from what the roadmap actually
 * carries. The design's intro spoke of "where your last interview lost marks"
 * and a job description's gaps — but the generator is only given the role, the
 * package and, when switched on, the analysed resume. So this says what is true.
 */
const introFor = (roadmap) => {
    const count = roadmap.modules?.length ?? 0
    const parts = [`${count} module${count === 1 ? "" : "s"} over ${roadmap.duration}`]

    if (roadmap.level) parts.push(`starting at ${roadmap.level.toLowerCase()} level`)

    const lead = `${parts.join(", ")}, for ${roadmap.role || "the role you named"} at ${roadmap.targetPackage}.`
    const personal = roadmap.useResume
        ? " It was written from your analysed resume, so it skips what you already show and leans on what is missing."
        : " It was written from the role alone; switch on your resume to have it skip what you already know."
    // Only roadmaps with computed lengths were sized to this assumption.
    const pace = Number.isFinite(roadmap.totalWeeks) ? " Durations assume about ten hours of study a week." : ""

    return `${lead}${personal}${pace}`
}

function RoadmapResult({ roadmap, onGenerateAnother, onHistory, generateCost }) {
    const generatedOn = formatLongDay(roadmap.createdAt)
    const count = roadmap.modules?.length ?? 0

    const chips = [
        roadmap.duration,
        `${count} module${count === 1 ? "" : "s"}`,
        // The level says where the plan starts; the server derives it rather than trusting the model.
        roadmap.level ? `Starts at ${roadmap.level.toLowerCase()}` : "",
    ].filter(Boolean)

    return (
        <div>
            <header className='flex flex-wrap items-end justify-between gap-[var(--space-5)] border-b border-[var(--color-divider)] pb-[var(--space-4)]'>
                <div className='min-w-0'>
                    <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>
                        Learning roadmap{generatedOn ? ` · generated ${generatedOn}` : ""}
                    </p>
                    <h1 className='m-0 mb-[var(--space-2)] font-display text-[28px] font-normal leading-[1.1] tracking-[-0.02em] md:text-[34px]'>
                        {roadmap.role || roadmap.title}, {roadmap.targetPackage}
                    </h1>
                    <p className='m-0 flex flex-wrap gap-[var(--space-2)] text-[11px] uppercase tracking-[0.06em]'>
                        {chips.map((chip) => (
                            <span key={chip} className='tnum rounded-[2px] border border-[var(--color-divider)] px-[7px] py-[2px] text-[var(--text-70)]'>{chip}</span>
                        ))}
                        {roadmap.useResume && (
                            <span className='rounded-[2px] border border-[var(--color-accent)] px-[7px] py-[2px] text-[var(--color-accent-700)]'>Built from your resume</span>
                        )}
                    </p>
                </div>

                <div className='flex flex-wrap gap-[var(--space-2)]'>
                    <button type="button" onClick={onGenerateAnother} className={button("secondary", "sm")}>
                        Generate another{generateCost}
                    </button>
                    <button type="button" onClick={onHistory} className={`${button("secondary", "sm")} lg:hidden`}>
                        History
                    </button>
                </div>
            </header>

            <p className='m-0 mt-[var(--space-5)] max-w-[66ch] text-[15px] leading-[1.8] hyphens-auto sm:text-justify'>
                {introFor(roadmap)}
            </p>

            <ol className='m-0 mt-[var(--space-5)] list-none border-t border-[var(--color-divider)] p-0'>
                {roadmap.modules.map((mod, index) => (
                    <ModuleCard key={`${index}-${mod.title}`} mod={mod} index={index} />
                ))}
            </ol>
        </div>
    )
}

export default RoadmapResult
