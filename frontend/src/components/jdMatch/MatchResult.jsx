import { useState } from 'react'
import { motion } from "motion/react"
import { FiCheck, FiCopy } from 'react-icons/fi'
import ScoreRing from '../ScoreRing'
import Tag from '../Tag'

const CARD = 'relative overflow-hidden rounded-2xl border border-white/10 bg-[#000000]/90 p-4 shadow-[0_8px_32px_rgba(0,0,0,0.2)]'

const verdictLabel = (score) => (score >= 75 ? "Strong match" : score >= 50 ? "Partial match" : "Weak match")

function CopyButton({ text }) {
    const [copied, setCopied] = useState(false)

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            // Clipboard access can be blocked; the text is still selectable.
        }
    }

    return (
        <button type="button" onClick={copy} aria-label={copied ? "Copied" : "Copy bullet point"} title="Copy"
            className='shrink-0 rounded-md p-1 text-white/40 transition hover:bg-white/10 hover:text-white'>
            {copied ? <FiCheck size={12} aria-hidden="true" /> : <FiCopy size={12} aria-hidden="true" />}
        </button>
    )
}

function Panel({ title, children }) {
    return (
        <section className={CARD}>
            <h3 className='mb-2.5 text-xs font-semibold text-white'>{title}</h3>
            {children}
        </section>
    )
}

const TextList = ({ items, empty }) =>
    items?.length ? (
        <ul className='list-disc space-y-1 pl-4 text-xs leading-5 text-white/70'>
            {items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
        </ul>
    ) : (
        <p className='text-xs text-white/40'>{empty}</p>
    )

function MatchResult({ match }) {
    return (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className='space-y-3'>
            <div className={`${CARD} flex flex-col items-center gap-4 sm:flex-row`}>
                <ScoreRing score={match.matchScore} label="Match score" />
                <div>
                    <p className='text-xs text-white/50'>{[match.jobTitle, match.company].filter(Boolean).join(" · ") || "Job description match"}</p>
                    <p className='text-lg font-bold text-white'>{verdictLabel(match.matchScore)}</p>
                    {match.verdict && <p className='mt-1 text-xs leading-5 text-white/60'>{match.verdict}</p>}
                    {match.resumeLabel && <p className='mt-2 text-[10px] text-white/40'>Matched against: {match.resumeLabel}</p>}
                </div>
            </div>

            <div className='grid gap-3 md:grid-cols-2'>
                <Panel title="Matched skills">
                    <div className='flex flex-wrap gap-1.5'>
                        {match.matchedSkills?.length
                            ? match.matchedSkills.map((skill, index) => <Tag key={`${index}-${skill}`} text={skill} color="green" />)
                            : <span className='text-xs text-white/40'>None found.</span>}
                    </div>
                </Panel>
                <Panel title="Missing keywords">
                    <div className='flex flex-wrap gap-1.5'>
                        {match.missingKeywords?.length
                            ? match.missingKeywords.map((keyword, index) => <Tag key={`${index}-${keyword}`} text={keyword} color="red" />)
                            : <span className='text-xs text-white/40'>Nothing important is missing.</span>}
                    </div>
                </Panel>
                <Panel title="Why you fit"><TextList items={match.strengths} empty="No strengths noted." /></Panel>
                <Panel title="Gaps to close"><TextList items={match.gaps} empty="No gaps noted." /></Panel>
            </div>

            <Panel title="Tailored bullet points">
                {match.tailoredBullets?.length ? (
                    <ul className='space-y-2'>
                        {match.tailoredBullets.map((bullet, index) => (
                            <li key={`${index}-${bullet}`} className='flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5'>
                                <p className='flex-1 text-xs leading-5 text-white/80'>{bullet}</p>
                                <CopyButton text={bullet} />
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className='text-xs text-white/40'>No bullet points suggested.</p>
                )}
            </Panel>

            <Panel title="Before you apply">
                {match.recommendations?.length ? (
                    <ol className='list-decimal space-y-1 pl-4 text-xs leading-5 text-white/70'>
                        {match.recommendations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
                    </ol>
                ) : (
                    <p className='text-xs text-white/40'>No recommendations.</p>
                )}
            </Panel>
        </motion.div>
    )
}

export default MatchResult
