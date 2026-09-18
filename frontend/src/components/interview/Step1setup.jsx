import { ArrowRight, Check, FileText, Upload } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useId, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { uploadResume as uploadResumeApi } from '../../apis/resume.api'
import { startInterview } from '../../apis/interview.api'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import { setResume } from '../../redux/resumeSlice'
import { button, FIELD_LABEL, INPUT } from '../controls'
import { formatLongDay } from '../scorer/reportView'

const TYPES = [
    { value: "technical", label: "Technical" },
    { value: "hr", label: "HR" },
]

const DIFFICULTIES = [
    { value: "mixed", label: "Mixed" },
    { value: "easy", label: "Easy" },
    { value: "medium", label: "Medium" },
    { value: "hard", label: "Hard" },
]

/**
 * Length, as the design words it. The price is NOT on these cards: it appears
 * once, on the confirm ticket. (The handoff's HTML also put it here, while its
 * README called the ticket "the only place it appears"; the ticket wins.)
 */
const LENGTHS = [
    { value: 3, label: "3 questions", minutes: 10 },
    { value: 6, label: "6 questions", minutes: 20 },
    { value: 10, label: "10 questions", minutes: 35 },
]

const minutesFor = (count) => LENGTHS.find((length) => length.value === count)?.minutes

/**
 * The design system's .seg: one bordered group, 1px dividers between options,
 * the chosen one carrying an inset accent ring and accent-700 text. Exposed to
 * assistive technology as radios, as before.
 */
function Segmented({ label, options, value, onChange }) {
    const labelId = useId()

    return (
        <div>
            <p id={labelId} className={FIELD_LABEL}>{label}</p>
            <div role="radiogroup" aria-labelledby={labelId} className='inline-flex overflow-hidden rounded-[4px] border border-[var(--color-divider)]'>
                {options.map((option, index) => (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={value === option.value}
                        onClick={() => onChange(option.value)}
                        className={`min-h-[38px] max-sm:min-h-11 cursor-pointer px-[12px] py-[7px] text-[13px] ${index > 0 ? "border-l border-[var(--color-divider)]" : ""} ${
                            value === option.value
                                ? "text-[var(--color-accent-700)] shadow-[inset_0_0_0_1px_var(--color-accent)]"
                                : "hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)]"
                        }`}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
        </div>
    )
}

/** The design system's themed switch: an accent track and knob when on, a divider track when off. */
function Switch({ checked, onChange, label }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            onClick={() => onChange(!checked)}
            className={`relative h-[26px] w-[46px] shrink-0 cursor-pointer rounded-[13px] border after:absolute after:inset-x-0 after:-inset-y-[10px] after:content-[''] ${
                checked
                    ? "border-[var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_16%,transparent)]"
                    : "border-[var(--color-divider)] bg-transparent"
            }`}
        >
            <span
                className={`absolute top-[3px] h-[18px] w-[18px] rounded-full transition-[left] duration-150 ease-out ${
                    checked ? "left-[23px] bg-[var(--color-accent)]" : "left-[3px] bg-[color-mix(in_srgb,var(--color-text)_35%,transparent)]"
                }`}
            />
        </button>
    )
}

function Step1setup({ user, setUser }) {
    const navigate = useNavigate()
    const dispatch = useDispatch()
    const pricing = usePricing()
    const roleId = useId()
    const companyId = useId()

    const { resume } = useSelector((state) => state.resume)
    const [role, setRole] = useState("");
    const [type, setType] = useState("technical");
    const [difficulty, setDifficulty] = useState("mixed")
    const [questionCount, setQuestionCount] = useState(6)
    const [company, setCompany] = useState("")
    const [useResume, setUseResume] = useState(!!resume)
    const [file, setFile] = useState(null)
    const [uploading, setUploading] = useState(false)
    const [starting, setStarting] = useState(false)
    const [error, setError] = useState(null)

    const applyBalance = (interviewCoin) => {
        if (typeof interviewCoin === "number") setUser((prev) => ({ ...prev, interviewCoin }))
    }

    const showError = (failure, fallback) =>
        setError({ message: errorMessage(failure, fallback), needsCoins: isInsufficientCoins(failure) })

    /**
     * Coins are charged by the server that does the work, and refunded there
     * if it fails. The browser used to charge itself first, with an amount it
     * chose, which meant the AI endpoints were free to anyone calling them directly.
     */
    const uploadResume = async () => {
        if (!file) {
            setError({ message: "Please choose a PDF first." })
            return
        }

        setError(null)
        setUploading(true)

        try {
            const result = await uploadResumeApi(file)
            dispatch(setResume(result?.data ?? null))
            applyBalance(result?.interviewCoin)
            setFile(null)
        } catch (uploadError) {
            showError(uploadError, "Upload failed. Please try again.")
        } finally {
            setUploading(false)
        }
    }

    const start = async () => {
        if (!role.trim() || starting) return

        setError(null)
        setStarting(true)

        try {
            const response = await startInterview({ role, type, useResume, resume, difficulty, questionCount, company })

            applyBalance(response?.interviewCoin)

            if (!response?.interviewId) {
                throw new Error("The interview could not be created. Please try again.")
            }

            navigate(`/interview/${response.interviewId}`)
        } catch (startError) {
            showError(startError, "Could not start the interview.")
            setStarting(false)
        }
    }

    const interviewCost = pricing["interview-start"]?.coinsByQuestions?.[questionCount]
    const uploadCost = pricing["resume-analysis"]?.coins

    const balance = Number.isFinite(user?.interviewCoin) ? user.interviewCoin : null
    const shortBy = Number.isFinite(interviewCost) && balance !== null && balance < interviewCost ? interviewCost - balance : 0
    const outOfCoins = shortBy > 0 || Boolean(error?.needsCoins)

    /** The longest interview the balance still covers, offered as the cheaper way in. */
    const affordable = [...LENGTHS]
        .reverse()
        .find((length) => length.value < questionCount && balance !== null && pricing["interview-start"]?.coinsByQuestions?.[length.value] <= balance)
    const affordableCost = affordable ? pricing["interview-start"].coinsByQuestions[affordable.value] : null

    const resumeName = resume?.label || resume?.fileName || resume?.suggestedRole || "Your resume"
    const resumeScore = resume?.report?.score ?? resume?.score
    const resumeDate = formatLongDay(resume?.report?.analysedAt ?? resume?.updatedAt)
    const canStart = Boolean(role.trim()) && !starting && !uploading && !(useResume && !resume)

    return (
        <div className='max-w-[1120px] px-[var(--space-3)] py-[var(--space-6)] md:p-[var(--space-8)]'>

            <header className='border-b border-[var(--color-divider)] pb-[var(--space-4)]'>
                <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>New mock interview</p>
                <h1 className='m-0 mb-[var(--space-2)] font-display text-[30px] font-normal leading-[1.1] tracking-[-0.02em] md:text-[34px]'>Set the room</h1>
                <p className='m-0 max-w-[62ch] text-[15px] leading-[1.75] text-[color-mix(in_srgb,var(--color-text)_72%,transparent)]'>
                    Questions are written for the role, the difficulty and the company you name, and drawn from your resume
                    when you let them be. Nothing is charged until you confirm.
                </p>
            </header>

            <div className='mt-[var(--space-6)] grid items-start gap-[var(--space-8)] lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]'>

                <form onSubmit={(event) => { event.preventDefault(); start() }} noValidate className='flex flex-col gap-[var(--space-6)]'>

                    <div>
                        <label htmlFor={roleId} className={FIELD_LABEL}>Target role</label>
                        <input
                            id={roleId}
                            type="text"
                            onChange={(e) => setRole(e.target.value)}
                            value={role}
                            maxLength={120}
                            placeholder='Backend Developer'
                            className={`${INPUT} min-h-[44px] text-[16px]`}
                        />
                        <p className='m-0 mt-[6px] text-[12px] text-[var(--text-55)]'>
                            The one line that shapes every question. Be specific — “Backend Developer” beats “Developer”.
                        </p>
                    </div>

                    <div className='grid gap-[var(--space-5)] [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]'>
                        <Segmented label="Interview type" options={TYPES} value={type} onChange={setType} />
                        <Segmented label="Difficulty" options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} />
                    </div>

                    <div>
                        <p id="length-label" className={FIELD_LABEL}>Length</p>
                        <div role="radiogroup" aria-labelledby="length-label" className='grid gap-[var(--space-2)] [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]'>
                            {LENGTHS.map((length) => {
                                const chosen = questionCount === length.value

                                return (
                                    <button
                                        key={length.value}
                                        type="button"
                                        role="radio"
                                        aria-checked={chosen}
                                        onClick={() => setQuestionCount(length.value)}
                                        className={`flex cursor-pointer flex-col gap-[2px] rounded-[4px] border px-[var(--space-3)] py-[11px] text-left ${
                                            chosen
                                                ? "border-[var(--color-accent)] shadow-[inset_0_0_0_1px_var(--color-accent)]"
                                                : "border-[var(--color-divider)] hover:bg-[var(--surface-55)]"
                                        }`}
                                    >
                                        <span className={`font-display text-[17px] font-semibold ${chosen ? "text-[var(--color-accent-800)]" : ""}`}>{length.label}</span>
                                        <span className={`text-[12px] ${chosen ? "text-[var(--color-accent-700)]" : "text-[var(--text-55)]"}`}>
                                            About {length.minutes} minutes
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    <div>
                        <label htmlFor={companyId} className={FIELD_LABEL}>
                            Target company <span className='text-[12px] normal-case tracking-normal text-[color-mix(in_srgb,var(--color-text)_45%,transparent)]'>optional</span>
                        </label>
                        <input
                            id={companyId}
                            type="text"
                            onChange={(e) => setCompany(e.target.value)}
                            value={company}
                            maxLength={60}
                            placeholder='Infosys, Zoho, Amazon…'
                            className={`${INPUT} min-h-[44px] text-[16px]`}
                        />
                        <p className='m-0 mt-[6px] text-[12px] text-[var(--text-55)]'>
                            Names a company's known interview style. Leave it empty for a generic product-company round.
                        </p>
                    </div>

                    <div className='border-t border-[var(--color-divider)] pt-[var(--space-5)]'>
                        <div className='flex items-start justify-between gap-[var(--space-4)]'>
                            <div>
                                <h2 className='m-0 mb-[var(--space-1)] font-display text-[19px] font-semibold'>Draw on my resume</h2>
                                <p className='m-0 max-w-[52ch] text-[13px] leading-[1.7] text-[var(--text-70)]'>
                                    Questions will reference your projects and stack by name, the way a real interviewer reads your
                                    resume before the call.
                                </p>
                            </div>
                            <Switch checked={useResume} onChange={setUseResume} label="Use my resume to personalise questions" />
                        </div>

                        {useResume && resume && (
                            <div className='mt-[var(--space-3)] flex items-center gap-[var(--space-3)] rounded-[4px] border border-[var(--color-divider)] bg-[color-mix(in_srgb,var(--color-surface)_50%,transparent)] px-[var(--space-3)] py-[11px]'>
                                <FileText size={16} strokeWidth={1.5} className='shrink-0 text-[var(--color-accent-700)]' aria-hidden="true" />
                                <span className='min-w-0 flex-1'>
                                    <span className='block truncate text-[14px]'>{resumeName}</span>
                                    <span className='block text-[12px] text-[var(--text-55)]'>
                                        {Number.isFinite(resumeScore) ? `Scored ${resumeScore}/100` : "Analysed"}
                                        {resumeDate ? ` on ${resumeDate}` : ""} · your default resume
                                    </span>
                                </span>
                                <Link to="/scorer" className='whitespace-nowrap text-[12px] text-[var(--color-accent-700)] no-underline hover:underline'>Change</Link>
                            </div>
                        )}

                        {useResume && (
                            <label
                                className='mt-[var(--space-3)] flex cursor-pointer flex-col items-center rounded-[4px] border border-dashed border-[color-mix(in_srgb,var(--color-text)_30%,transparent)] px-[var(--space-4)] py-[var(--space-4)] text-center hover:border-[var(--color-accent)] has-[:focus-visible]:border-[var(--color-accent)]'
                            >
                                <Upload size={18} strokeWidth={1.5} className='mb-[var(--space-2)] text-[var(--color-accent-700)]' aria-hidden="true" />
                                <span className='text-[14px]'>{file ? file.name : resume ? "Upload a different resume" : "Upload your resume"}</span>
                                <span className='mt-[var(--space-1)] max-w-[52ch] text-[12px] text-[var(--text-55)]'>
                                    {resume
                                        ? "It joins your library and is used for interviews from now on."
                                        : "Questions are drawn from it. It joins your library and is scored when uploaded."}
                                </span>
                                <input type="file" className='sr-only' accept='.pdf,application/pdf'
                                    onChange={(e) => { if (e.target.files[0]) setFile(e.target.files[0]) }} />
                            </label>
                        )}

                        {useResume && file && (
                            <button type="button" onClick={uploadResume} disabled={uploading} className={`${button("secondary", "sm")} mt-[var(--space-2)]`}>
                                {uploading ? "Analysing…" : `Upload and score${costLabel(uploadCost)}`}
                            </button>
                        )}
                    </div>
                </form>

                <aside className='flex flex-col gap-[var(--space-4)] lg:sticky lg:top-[var(--space-8)]'>

                    {/* The ticket: what will run, and the price — the only place it appears. */}
                    <section aria-labelledby="ticket-heading" className='relative overflow-hidden rounded-[4px] bg-[var(--color-ink)] p-[var(--space-5)] text-[var(--ink-text)]'>
                        <span aria-hidden="true" className='tnum pointer-events-none absolute right-[var(--space-3)] top-[-20px] font-display text-[130px] leading-none text-[var(--color-accent)] opacity-10'>
                            {String(questionCount).padStart(2, "0")}
                        </span>

                        <p id="ticket-heading" className='relative m-0 mb-[var(--space-3)] text-[10px] uppercase tracking-[0.12em] text-[var(--color-accent-300)]'>What will run</p>

                        <dl className='relative m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-[var(--space-4)] gap-y-[var(--space-2)] text-[13px]'>
                            <dt className='text-[var(--ink-text-55)]'>Role</dt>
                            <dd className='m-0 truncate text-right font-display text-[15px]'>{role.trim() || "—"}</dd>
                            <dt className='text-[var(--ink-text-55)]'>Type</dt>
                            <dd className='m-0 text-right'>{TYPES.find((option) => option.value === type)?.label}</dd>
                            <dt className='text-[var(--ink-text-55)]'>Difficulty</dt>
                            <dd className='m-0 text-right'>{DIFFICULTIES.find((option) => option.value === difficulty)?.label}</dd>
                            <dt className='text-[var(--ink-text-55)]'>Questions</dt>
                            <dd className='tnum m-0 text-right'>{questionCount} · about {minutesFor(questionCount)} min</dd>
                            <dt className='text-[var(--ink-text-55)]'>Resume</dt>
                            <dd className='m-0 text-right'>{useResume ? (resume ? "Used" : "Needed") : "Not used"}</dd>
                        </dl>

                        <div className='relative mt-[var(--space-4)] flex items-baseline justify-between gap-[var(--space-2)] border-t border-[rgba(243,242,242,0.18)] pt-[var(--space-3)]'>
                            <span className='text-[13px] text-[rgba(243,242,242,0.7)]'>Cost</span>
                            <span className='tnum font-display text-[26px]'>
                                {Number.isFinite(interviewCost) ? interviewCost : "—"} <span className='text-[13px] text-[var(--ink-text-55)]'>coins</span>
                            </span>
                        </div>
                        {balance !== null && Number.isFinite(interviewCost) && !outOfCoins && (
                            <p className='tnum relative m-0 mt-[var(--space-1)] text-right text-[12px] text-[var(--ink-text-50)]'>
                                Balance {balance} → {balance - interviewCost}
                            </p>
                        )}

                        {outOfCoins ? (
                            <div className='relative mt-[var(--space-4)] border-l-2 border-[var(--color-accent)] pl-[var(--space-3)]'>
                                <p className='m-0 text-[13px] leading-[1.6] text-[var(--ink-text-85)]'>
                                    {balance !== null ? <>You have <span className='tnum'>{balance}</span>. </> : null}
                                    Nothing has been charged.
                                </p>
                                <div className='mt-[var(--space-3)] flex flex-col gap-[var(--space-2)]'>
                                    <Link
                                        to="/billing"
                                        state={{
                                            shortfall: {
                                                what: "that interview",
                                                detail: `A ${questionCount}-question interview costs ${interviewCost} coins${balance !== null ? ` and you have ${balance}` : ""}.`,
                                                back: "/interview",
                                                backLabel: "Back to setup",
                                            },
                                        }}
                                        className='inline-flex min-h-[44px] items-center justify-center rounded-[4px] border border-[var(--color-accent-500)] bg-[var(--ink-accent-tint-soft)] font-display text-[14px] font-semibold text-[var(--color-accent-200)] no-underline hover:bg-[var(--ink-accent-tint)]'
                                    >
                                        Top up coins
                                    </Link>
                                    {affordable && (
                                        <button
                                            type="button"
                                            onClick={() => { setQuestionCount(affordable.value); setError(null) }}
                                            className='min-h-[36px] cursor-pointer rounded-[4px] border border-[var(--ink-rule-strong)] font-display text-[13px] text-[var(--ink-text)] hover:bg-[rgba(243,242,242,0.07)]'
                                        >
                                            Use {affordable.value} questions · {affordableCost} coins
                                        </button>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <>
                                {error && (
                                    <p role="alert" className='relative m-0 mt-[var(--space-4)] border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[13px] leading-[1.6] text-[var(--color-accent-200)]'>
                                        {error.message}
                                    </p>
                                )}
                                <button
                                    type="button"
                                    onClick={start}
                                    disabled={!canStart}
                                    className='relative mt-[var(--space-4)] inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-[6px] rounded-[4px] border border-[var(--color-accent-500)] bg-[var(--ink-accent-tint-soft)] px-[11px] font-display text-[15px] font-semibold text-[var(--color-accent-200)] hover:bg-[var(--ink-accent-tint)] disabled:cursor-not-allowed disabled:opacity-45'
                                >
                                    {starting ? "Starting…" : <>Begin interview <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" /></>}
                                </button>
                                <p className='relative m-0 mt-[var(--space-2)] text-center text-[11px] text-[var(--ink-text-45)]'>
                                    Refunded in full if the interviewer fails to start.
                                </p>
                            </>
                        )}
                    </section>

                    <section className='rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]'>
                        <h3 className='m-0 mb-[11px] font-display text-[15px] font-semibold'>Before you begin</h3>
                        <ul className='m-0 flex list-none flex-col gap-[var(--space-2)] p-0 text-[13px] leading-[1.6]'>
                            {[
                                "Answer out loud — the transcript is what gets marked.",
                                "Each question has its own countdown. When it runs out, the answer is submitted as it stands.",
                                "A coding question opens an editor in the answer column.",
                            ].map((note) => (
                                <li key={note} className='grid grid-cols-[16px_minmax(0,1fr)] gap-[var(--space-2)]'>
                                    <Check size={14} strokeWidth={2} className='mt-[3px] text-[var(--color-accent-700)]' aria-hidden="true" />
                                    <span>{note}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                </aside>
            </div>
        </div>
    )
}

export default Step1setup
