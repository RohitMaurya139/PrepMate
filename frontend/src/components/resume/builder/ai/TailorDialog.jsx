import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Copy } from 'lucide-react'
import { costLabel } from '../../../../hooks/usePricing'
import { getAt, refKey } from '../../model/paths.js'
import TextAreaField from '../fields/TextAreaField.jsx'
import TextField from '../fields/TextField.jsx'
import { refLabel } from '../sectionMeta.js'
import { ALERT, BUTTON, HINT, LINK, PRIMARY_BUTTON } from '../styles.js'

const JOB_MIN_CHARS = 200
const JOB_MAX_CHARS = 15_000

const PLACE_TEXT = { summary: 'your summary', experience: 'your experience', projects: 'your projects' }

const FIELDSET = 'm-0 flex flex-col gap-[var(--space-2)] rounded-[4px] border border-[var(--color-divider)] p-[var(--space-3)]'
const LEGEND = 'px-[4px] font-display text-[14px] font-semibold'

/**
 * The suggestions for one job, to tick through. Only what's ticked is applied;
 * keywords start unticked, because only the user knows whether they're true.
 */
function TailorReview({ resume, suggestions, onApply, onApplyToCopy, onEditJob, onDiscard }) {
    const copyHintId = useId()
    const bullets = suggestions.bullets.filter(({ ref }) => typeof getAt(resume, ref)?.text === 'string')
    const skillOrder = suggestions.skillOrder.filter(({ ref }) => resume.skillGroups.some((group) => group.id === ref.entryId))

    const [choice, setChoice] = useState(() => ({
        summary: Boolean(suggestions.summary),
        skillOrder: skillOrder.map(({ ref }) => ref.entryId),
        bullets: bullets.map(({ ref }) => refKey(ref)),
        keywords: [],
    }))

    const [copy, setCopy] = useState({ busy: false, message: '' })

    const applyToCopy = async () => {
        setCopy({ busy: true, message: '' })

        const result = await onApplyToCopy(choice)

        setCopy({ busy: false, message: result.ok ? '' : result.message })
    }

    const toggle = (field, value) =>
        setChoice((current) => ({
            ...current,
            [field]: current[field].includes(value) ? current[field].filter((item) => item !== value) : [...current[field], value],
        }))

    const count = (choice.summary ? 1 : 0) + choice.skillOrder.length + choice.bullets.length + choice.keywords.length
    const empty = !suggestions.summary && !skillOrder.length && !bullets.length && !suggestions.missingKeywords.length

    return (
        <div className='flex flex-col gap-[var(--space-4)]'>
            <p className='m-0 text-[14px] leading-[1.7] text-[var(--text-65)]'>
                Tick what to apply. Every suggestion is built from what your resume already says, so check that each one reads true.
            </p>

            {empty && <p className='m-0 text-[14px] text-[var(--text-65)]'>There were no changes to suggest for this job.</p>}

            {suggestions.summary && (
                <fieldset className={FIELDSET}>
                    <legend className={LEGEND}>Summary</legend>
                    <label className='flex cursor-pointer items-start gap-[var(--space-2)]'>
                        <input type='checkbox' checked={choice.summary} className='mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)]'
                            onChange={(event) => setChoice((current) => ({ ...current, summary: event.target.checked }))} />
                        <span className='text-[14px] leading-[1.7]'>{suggestions.summary}</span>
                    </label>
                    {resume.summary.trim() && <p className='m-0 text-[12px] leading-[1.6] text-[var(--text-55)]'>Now: {resume.summary}</p>}
                </fieldset>
            )}

            {skillOrder.length > 0 && (
                <fieldset className={FIELDSET}>
                    <legend className={LEGEND}>Skill order</legend>
                    <p className={HINT}>Skills this job asks for move to the front of their line.</p>
                    {skillOrder.map(({ ref, skills }) => {
                        const group = resume.skillGroups.find((item) => item.id === ref.entryId)

                        return (
                            <label key={ref.entryId} className='flex cursor-pointer items-start gap-[var(--space-2)]'>
                                <input type='checkbox' checked={choice.skillOrder.includes(ref.entryId)} className='mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)]'
                                    onChange={() => toggle('skillOrder', ref.entryId)} />
                                <span className='text-[14px] leading-[1.7]'>
                                    <strong className='font-semibold'>{group.label.trim() || 'Skills'}:</strong> {skills.join(', ')}
                                </span>
                            </label>
                        )
                    })}
                </fieldset>
            )}

            {bullets.length > 0 && (
                <fieldset className={FIELDSET}>
                    <legend className={LEGEND}>Bullet points</legend>
                    {bullets.map(({ ref, text, reason }) => {
                        const key = refKey(ref)

                        return (
                            <label key={key} className='flex cursor-pointer items-start gap-[var(--space-2)] border-t border-[var(--color-divider)] pt-[var(--space-2)] first-of-type:border-t-0 first-of-type:pt-0'>
                                <input type='checkbox' checked={choice.bullets.includes(key)} className='mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)]'
                                    onChange={() => toggle('bullets', key)} />
                                <span className='flex min-w-0 flex-col gap-[2px]'>
                                    <span className='text-[11px] uppercase tracking-[0.06em] text-[var(--text-55)]'>{refLabel(resume, ref)}</span>
                                    <span className='text-[14px] leading-[1.7]'>{text}</span>
                                    <span className='text-[12px] leading-[1.6] text-[var(--text-55)]'>Now: {getAt(resume, ref).text}</span>
                                    {reason && <span className='text-[12px] leading-[1.6] text-[var(--color-accent-700)]'>{reason}</span>}
                                </span>
                            </label>
                        )
                    })}
                </fieldset>
            )}

            {suggestions.missingKeywords.length > 0 && (
                <fieldset className={FIELDSET}>
                    <legend className={LEGEND}>Keywords your resume doesn&apos;t mention</legend>
                    <p className='m-0 text-[12px] leading-[1.6] text-[var(--color-accent-800)]'>Tick only skills you really have. Ticked keywords are added to your skills.</p>
                    <div className='flex flex-wrap gap-[var(--space-2)]'>
                        {suggestions.missingKeywords.map(({ keyword, where }) => (
                            <label key={keyword} className='inline-flex min-h-11 cursor-pointer items-center gap-[var(--space-2)] rounded-[4px] border border-[var(--color-divider)] px-[var(--space-3)] text-[14px] has-[:checked]:border-[var(--color-accent)] sm:min-h-9'>
                                <input type='checkbox' checked={choice.keywords.includes(keyword)} className='h-4 w-4 accent-[var(--color-accent)]'
                                    onChange={() => toggle('keywords', keyword)} />
                                {keyword}
                                {Object.hasOwn(PLACE_TEXT, where) && <span className='text-[12px] text-[var(--text-55)]'>· worth a mention in {PLACE_TEXT[where]}</span>}
                            </label>
                        ))}
                    </div>
                </fieldset>
            )}

            {copy.message && (
                <p role='alert' className={ALERT}>{copy.message}</p>
            )}

            <div className='flex flex-wrap gap-[var(--space-2)] border-t border-[var(--color-divider)] pt-[var(--space-4)]'>
                <button type='button' onClick={() => onApply(choice)} disabled={!count || copy.busy} className={PRIMARY_BUTTON}>
                    Apply {count} {count === 1 ? 'change' : 'changes'}
                </button>
                {onApplyToCopy && (
                    <button type='button' onClick={applyToCopy} disabled={!count || copy.busy} aria-describedby={copyHintId} className={BUTTON}>
                        <Copy size={14} strokeWidth={1.6} aria-hidden='true' /> {copy.busy ? 'Saving a copy…' : 'Apply to a copy'}
                    </button>
                )}
                <button type='button' onClick={onEditJob} className={BUTTON}>
                    <ArrowLeft size={14} strokeWidth={1.6} aria-hidden='true' /> Change job
                </button>
                <button type='button' onClick={onDiscard} className={BUTTON}>Discard suggestions</button>
            </div>

            {onApplyToCopy && (
                <p id={copyHintId} className={HINT}>
                    Apply to a copy leaves this resume as it is and opens a new one with the changes, named after the job.
                </p>
            )}
        </div>
    )
}

/**
 * Tailor the resume to one job: paste its description, pay once, then tick
 * through the suggestions. Nothing changes until "Apply", which can be undone,
 * or "Apply to a copy", which leaves this resume untouched.
 */
function TailorDialog({ resume, tailoring, cost, onApply, onApplyToCopy }) {
    const formId = useId()
    const [job, setJob] = useState({ title: '', company: '', description: '' })
    const [editingJob, setEditingJob] = useState(false)

    const { busy, data, error } = tailoring
    const chars = job.description.trim().length

    const setField = (field) => (value) => setJob((current) => ({ ...current, [field]: value }))

    const submit = (event) => {
        event.preventDefault()
        setEditingJob(false)
        tailoring.run({ draft: resume, jobDescription: job.description.trim(), jobTitle: job.title.trim(), company: job.company.trim() })
    }

    if (data && !editingJob) {
        return (
            <TailorReview
                key={tailoring.version}
                resume={resume}
                suggestions={data}
                onApply={onApply}
                onApplyToCopy={onApplyToCopy ? (choice) => onApplyToCopy(choice, job) : undefined}
                onEditJob={() => setEditingJob(true)}
                onDiscard={tailoring.clear}
            />
        )
    }

    return (
        <form id={formId} onSubmit={submit} className='flex flex-col gap-[var(--space-4)]'>
            <p className='m-0 text-[14px] leading-[1.7] text-[var(--text-65)]'>
                Paste the job you&apos;re applying for. You&apos;ll get a sharper summary, your skills in the order this job cares about,
                stronger bullets and the keywords you&apos;re missing, to review one by one.
            </p>

            <div className='grid gap-[var(--space-3)] sm:grid-cols-2'>
                <TextField label='Job title (optional)' value={job.title} maxLength={120} placeholder='Backend Developer'
                    onChange={setField('title')} />
                <TextField label='Company (optional)' value={job.company} maxLength={80} placeholder='Acme Technologies'
                    onChange={setField('company')} />
            </div>

            <TextAreaField
                label='Job description'
                rows={9}
                value={job.description}
                maxLength={JOB_MAX_CHARS}
                placeholder='Paste the full job description'
                hint={chars < JOB_MIN_CHARS ? `${chars} of at least ${JOB_MIN_CHARS} characters` : `${chars.toLocaleString('en-US')} characters`}
                onChange={setField('description')}
            />

            {error && (
                <p role='alert' className={ALERT}>
                    {error.message}
                    {error.needsCoins && <> <Link to='/billing' className={LINK}>Buy coins</Link></>}
                </p>
            )}

            <div className='flex flex-wrap gap-[var(--space-2)]'>
                <button type='submit' disabled={busy || chars < JOB_MIN_CHARS} className={PRIMARY_BUTTON}>
                    {busy ? 'Reading the job…' : `Get suggestions${costLabel(cost)}`}
                </button>
                {data && (
                    <button type='button' onClick={() => setEditingJob(false)} className={BUTTON}>
                        Back to suggestions
                    </button>
                )}
            </div>

            <p role='status' className='sr-only'>{busy ? 'Reading the job description' : ''}</p>
        </form>
    )
}

export default TailorDialog
