import { useState } from 'react'
import { ArrowRight, FileText, Layers, Mic, Star, Target } from 'lucide-react'

import LoginModel from '../components/LoginModel'
import { priceTables, toolPrices } from '../components/landing/landingPrices'
import { MAX_RESUMES } from '../components/resumeLibrary/libraryFormat'
import femaleVideo from '../assets/female-ai.mp4'

/**
 * The public landing page, on the redesign's editorial system: ink for the
 * header, the hero and the sign-in close; paper for the long-form middle.
 *
 * The hero's screenshot (a blurred image.png) is replaced by a live miniature of
 * the interview room. Every price is read from backend/shared/pricing.js — see
 * landingPrices.js — and every claim about how the product behaves was checked
 * against the code; several lines in the design's copy were not true and are
 * rewritten below where they occur.
 */

const INK_LINK = 'text-[13px] text-[rgba(243,242,242,0.7)] no-underline hover:text-[var(--color-accent-200)]'
const INK_BUTTON =
    'inline-flex cursor-pointer items-center justify-center gap-[6px] whitespace-nowrap rounded-[4px] border border-[var(--color-accent-500)] font-display font-semibold text-[var(--color-accent-200)] hover:bg-[var(--ink-accent-tint)]'
const SECTION_HEAD = 'mb-[var(--space-8)] flex items-baseline gap-[var(--space-4)]'
const SECTION_TITLE = 'm-0 min-w-0 font-display text-[26px] font-semibold sm:whitespace-nowrap sm:text-[32px]'

function Logo({ size = 26 }) {
    return (
        <span
            aria-hidden="true"
            style={{ width: size, height: size }}
            className='grid shrink-0 place-items-center rounded-[2px] border border-[var(--color-accent-400)] font-display text-[15px] leading-none text-[var(--color-accent-300)]'
        >
            F
        </span>
    )
}

const STEPS = [
    {
        title: "Upload your resume",
        body: "It comes back marked out of 100 against a published scheme, with the exact lines to change and what each fix is worth.",
    },
    {
        title: "Sit the interview",
        body: "Choose the role, the difficulty, the length and the company. The interviewer speaks; you answer out loud, or write code when the question calls for it.",
    },
    {
        title: "Read the marking",
        body: "Every answer is scored on eight skills and set beside a model answer, so you can see the gap rather than guess at it.",
    },
    {
        title: "Close the gap",
        body: "A roadmap is generated from what you missed — weekly modules, a tutorial video and checked documentation for each.",
    },
]

const toolsWithPrices = () => {
    const prices = toolPrices()

    return [
        {
            Icon: FileText,
            title: "Resume builder",
            body: "Four one-page templates that survive parsers. Autosaves, imports from a resume you already uploaded, and warns you about weak openers as you type.",
            meta: "PDF and Word downloads free",
        },
        {
            Icon: Star,
            title: "Resume scorer",
            // The design said "the same resume always scores the same". The marks
            // are added up in code, but it is the saved report for identical text
            // that makes a repeat upload identical — so that is what it says.
            body: "Marks out of 100 across seven categories. The model never writes the number — the marks are added up in code, and the same file for the same role returns the same report.",
            meta: `${prices.scorer} · keep up to ${MAX_RESUMES === 5 ? "five" : MAX_RESUMES} resumes`,
        },
        {
            Icon: Target,
            title: "JD match",
            body: "Paste a job description and see which of your resumes fits it. The keyword check runs free before you spend anything on the full analysis.",
            meta: `Keyword check free · analysis ${prices.jdMatch}`,
        },
        {
            Icon: Mic,
            title: "Mock interview",
            body: "Three, six or ten questions, drawn from your resume and the company you name. Voice in, voice out, with a code editor when the question needs one.",
            meta: prices.interview,
        },
        {
            Icon: Layers,
            title: "Learning roadmap",
            body: "Weekly modules for the role you are chasing, each with a tutorial video and documentation links that are requested before they are saved.",
            meta: prices.roadmap,
        },
    ]
}

/** The hero's working miniature of the interview room, replacing the blurred screenshot. */
function RoomMiniature() {
    return (
        <figure className='m-0 rounded-[4px] border border-[rgba(243,242,242,0.18)] bg-[rgba(243,242,242,0.03)] p-[var(--space-4)]'>
            <div className='mb-[var(--space-4)] flex items-center gap-[var(--space-2)] border-b border-[var(--ink-rule)] pb-[var(--space-3)]'>
                <span className='text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-300)]'>Question 3 of 6</span>
                <span className='flex-1' />
                <span className='tnum font-display text-[15px] text-[rgba(243,242,242,0.8)]'>01:08</span>
            </div>

            <div className='grid items-start gap-[var(--space-4)] sm:grid-cols-[132px_minmax(0,1fr)]'>
                <div>
                    <video
                        src={femaleVideo}
                        autoPlay
                        muted
                        loop
                        playsInline
                        aria-hidden="true"
                        className='aspect-square w-[132px] rounded-[2px] border border-[rgba(243,242,242,0.18)] object-cover'
                        style={{ filter: "sepia(0.18) saturate(0.85) contrast(1.05)" }}
                    />
                    <span className='mt-[var(--space-2)] inline-flex items-center gap-[6px]'>
                        <span className='motion-keep inline-flex h-[10px] items-end gap-[2px]' aria-hidden="true">
                            {[1, 2, 3].map((bar) => (
                                <i
                                    key={bar}
                                    className='block h-[10px] w-[2px] origin-bottom bg-[var(--color-accent-300)]'
                                    style={{ animation: `speakingBar${bar} 0.9s ease-in-out infinite` }}
                                />
                            ))}
                        </span>
                        <span className='text-[10px] uppercase tracking-[0.06em] text-[var(--color-accent-200)]'>Speaking</span>
                    </span>
                </div>

                <div>
                    <p className='m-0 mb-[var(--space-3)] font-display text-[20px] font-normal leading-[1.25] sm:text-[22px]'>
                        Explain the difference between a process and a thread, and when you would choose one over the other.
                    </p>
                    <p className='m-0 border-l border-[var(--color-accent-600)] pl-[11px] text-[13px] leading-[1.7] text-[var(--ink-text-60)]'>
                        A process is an independent program in execution with its own memory space, while threads live inside a
                        process and share that memory. That sharing is the whole trade-off…
                    </p>
                </div>
            </div>
        </figure>
    )
}

function PriceTable({ rows }) {
    return (
        <table className='w-full border-collapse text-[14px]'>
            <tbody>
                {rows.map((row) => (
                    <tr key={row.label}>
                        <td className='border-b border-[var(--color-divider)] py-[var(--space-2)] pr-[var(--space-3)]'>{row.label}</td>
                        <td
                            className={`tnum border-b border-[var(--color-divider)] py-[var(--space-2)] text-right ${
                                row.price === null ? "text-[var(--color-accent-700)]" : ""
                            }`}
                        >
                            {row.price === null ? "Free" : row.price}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    )
}

function Home({ setUser }) {
    const [showLogin, setShowLogin] = useState(false)
    const openLogin = () => setShowLogin(true)
    const [paidRows, smallerRows] = priceTables()

    return (
        <div className='min-h-screen overflow-x-hidden bg-[var(--color-paper)] text-[var(--color-text)]'>

            <header className='sticky top-0 z-10 border-b border-[var(--ink-rule)] bg-[var(--color-ink)] text-[var(--ink-text)]'>
                <div className='mx-auto flex max-w-[1180px] items-center gap-[var(--space-4)] px-[var(--space-3)] py-[var(--space-3)] md:px-[var(--space-6)]'>
                    <Logo />
                    <span className='flex-1 font-display text-[17px] font-semibold tracking-[-0.01em]'>FresherAI</span>
                    <nav aria-label="On this page" className='hidden gap-[var(--space-5)] sm:flex'>
                        <a href="#how" className={INK_LINK}>How it works</a>
                        <a href="#tools" className={INK_LINK}>Tools</a>
                        <a href="#pricing" className={INK_LINK}>Pricing</a>
                    </nav>
                    <button type="button" onClick={openLogin} className={`${INK_BUTTON} min-h-[36px] px-[var(--space-3)] text-[13px] max-sm:min-h-11`}>
                        Sign in
                    </button>
                </div>
            </header>

            <main>
                <section className='relative overflow-hidden bg-[var(--color-ink)] px-[var(--space-3)] pb-[73px] pt-[var(--space-10)] text-[var(--ink-text)] md:px-[var(--space-6)] md:pt-[var(--space-12)]'>
                    <div className='mx-auto grid max-w-[1180px] items-center gap-[var(--space-10)] [grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))]'>
                        <div>
                            <p className='m-0 mb-[var(--space-4)] text-[11px] uppercase tracking-[0.14em] text-[var(--color-accent-300)]'>
                                Interview practice for first jobs
                            </p>
                            <h1
                                className='m-0 mb-[var(--space-5)] font-display text-[40px] font-normal leading-[1.05] tracking-[-0.025em] md:text-[58px]'
                                style={{ textWrap: "pretty" }}
                            >
                                Sit the interview before it counts.
                            </h1>
                            <p className='m-0 mb-[var(--space-6)] max-w-[48ch] text-[17px] leading-[1.75] text-[rgba(243,242,242,0.82)]'>
                                An AI interviewer asks the questions out loud, listens to your answer, and marks it. You get a score
                                out of 100, the model answer for every question, and a roadmap built from what you missed.
                            </p>

                            <div className='flex flex-wrap items-center gap-[var(--space-4)]'>
                                <button
                                    type="button"
                                    onClick={openLogin}
                                    className={`${INK_BUTTON} min-h-[44px] bg-[var(--ink-accent-tint-soft)] px-[var(--space-5)] py-[11px] text-[15px]`}
                                >
                                    Start free with Google <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
                                </button>
                                {/* The design said "500 coins to start — enough for six interviews". A new
                                    account gets 150 (user.model.js); the 500 was the dev test account. */}
                                <p className='m-0 text-[13px] text-[var(--ink-text-55)]'>
                                    No card needed. Your starting coins
                                    <br className='hidden sm:block' /> cover your first interviews.
                                </p>
                            </div>
                        </div>

                        <RoomMiniature />
                    </div>
                </section>

                <section id="how" className='mx-auto max-w-[1180px] scroll-mt-[64px] px-[var(--space-3)] py-[var(--space-12)] md:px-[var(--space-6)]'>
                    <div className={SECTION_HEAD}>
                        <h2 className={SECTION_TITLE}>How it works</h2>
                        <span className='h-px min-w-[var(--space-3)] flex-1 bg-[var(--color-divider)]' aria-hidden="true" />
                        <span className='min-w-0 text-right text-[13px] text-[var(--text-55)]'>About forty minutes, end to end</span>
                    </div>

                    <ol className='m-0 grid list-none gap-y-[var(--space-6)] p-0 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]'>
                        {STEPS.map((step, index) => (
                            <li key={step.title} className='border-[var(--color-divider)] px-[var(--space-5)] first:pl-0 last:pr-0 [&:not(:last-child)]:border-r'>
                                <p className='tnum m-0 mb-[var(--space-3)] font-display text-[40px] leading-none text-[var(--color-accent)]'>
                                    {String(index + 1).padStart(2, "0")}
                                </p>
                                <h3 className='m-0 mb-[var(--space-2)] text-[19px] font-semibold'>{step.title}</h3>
                                <p className='m-0 text-[14px] leading-[1.75] text-[color-mix(in_srgb,var(--color-text)_75%,transparent)]'>{step.body}</p>
                            </li>
                        ))}
                    </ol>
                </section>

                <section id="tools" className='scroll-mt-[64px] border-t border-[var(--color-divider)] bg-[color-mix(in_srgb,var(--color-surface)_45%,transparent)]'>
                    <div className='mx-auto max-w-[1180px] px-[var(--space-3)] py-[var(--space-12)] md:px-[var(--space-6)]'>
                        <div className={SECTION_HEAD}>
                            <h2 className={SECTION_TITLE}>Five tools, one account</h2>
                            <span className='h-px min-w-[var(--space-3)] flex-1 bg-[var(--color-divider)]' aria-hidden="true" />
                        </div>

                        <div className='grid gap-[var(--space-4)] [grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))]'>
                            {toolsWithPrices().map(({ Icon, title, body, meta }) => (
                                <article key={title} className='flex flex-col gap-[var(--space-2)] rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]'>
                                    <span className='mb-[var(--space-1)] grid h-[34px] w-[34px] place-items-center rounded-[4px] border border-[var(--color-accent-400)] text-[var(--color-accent-700)]'>
                                        <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                                    </span>
                                    <h3 className='m-0 text-[17px] font-semibold leading-[1.2]'>{title}</h3>
                                    <p className='m-0 flex-1 text-[14px] leading-[1.7] text-[var(--text-70)]'>{body}</p>
                                    <p className='tnum m-0 text-[12px] text-[var(--text-55)]'>{meta}</p>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                <section className='border-t border-[var(--color-divider)]'>
                    <div className='mx-auto max-w-[1180px] px-[var(--space-3)] py-[var(--space-12)] md:px-[var(--space-6)]'>
                        <div className={SECTION_HEAD}>
                            <h2 className={SECTION_TITLE}>A marked answer</h2>
                            <span className='h-px min-w-[var(--space-3)] flex-1 bg-[var(--color-divider)]' aria-hidden="true" />
                            <span className='hidden text-[13px] text-[var(--text-55)] sm:inline'>Question 3 · Software Development Engineer</span>
                        </div>

                        <div className='grid gap-[var(--space-8)] md:grid-cols-2'>
                            <div>
                                <p className='m-0 mb-[var(--space-2)] text-[11px] uppercase tracking-[0.1em] text-[var(--text-60)]'>
                                    What the candidate said · scored <span className='tnum'>78</span>
                                </p>
                                <p className='m-0 mb-[var(--space-4)] max-w-[66ch] text-[15px] leading-[1.75]' style={{ textAlign: "justify", hyphens: "auto" }}>
                                    “A process is an independent program in execution with its own memory space, while threads live inside a
                                    process and share that memory. That sharing is the whole trade-off: threads are cheap to create and can
                                    pass data without serialising it, but one bad write corrupts the others, so you pay for it in locking. I
                                    would reach for separate processes when I want isolation.”
                                </p>
                                <p className='m-0 border-l-2 border-[var(--color-accent-400)] pl-[var(--space-3)] text-[14px] leading-[1.7] text-[var(--text-70)]'>
                                    Strong on the trade-off, and the locking cost is the right instinct. You never said what a context
                                    switch costs, and a real interviewer would have asked next.
                                </p>
                            </div>

                            <div className='md:border-l md:border-[var(--color-divider)] md:pl-[var(--space-8)]'>
                                <p className='m-0 mb-[var(--space-2)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>The model answer</p>
                                <p className='m-0 max-w-[66ch] text-[15px] leading-[1.75]' style={{ textAlign: "justify", hyphens: "auto" }}>
                                    A process owns its address space; threads share one. Creating a process costs a page-table copy, so it
                                    is measured in milliseconds, while a thread is measured in microseconds — but a context switch between
                                    processes flushes more cache than one between threads. Choose processes for isolation and for work that
                                    must survive a crash; choose threads for shared in-memory state and fast hand-off. When in doubt,
                                    processes with message passing are easier to reason about than threads with locks.
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                <section id="pricing" className='scroll-mt-[64px] border-t border-[var(--color-divider)] bg-[color-mix(in_srgb,var(--color-surface)_45%,transparent)]'>
                    <div className='mx-auto max-w-[1180px] px-[var(--space-3)] py-[var(--space-12)] md:px-[var(--space-6)]'>
                        <div className={`${SECTION_HEAD} !mb-[var(--space-4)]`}>
                            <h2 className={SECTION_TITLE}>What things cost</h2>
                            <span className='h-px min-w-[var(--space-3)] flex-1 bg-[var(--color-divider)]' aria-hidden="true" />
                        </div>
                        {/* The design said coins are "charged when the work succeeds". They are charged
                            before it runs and refunded if it fails (shared/coins.js), so that is what it says. */}
                        <p className='m-0 mb-[var(--space-6)] max-w-[66ch] text-[15px] leading-[1.75] text-[var(--text-70)]'>
                            One balance of coins, charged by the server before the work runs and refunded in full if it fails.
                            Prices are set on the server, so nothing is decided in the browser.
                        </p>

                        <div className='grid gap-x-[var(--space-10)] gap-y-[var(--space-4)] md:grid-cols-2'>
                            <PriceTable rows={paidRows} />
                            <PriceTable rows={smallerRows} />
                        </div>
                    </div>
                </section>

                <section id="signin" className='relative scroll-mt-[64px] overflow-hidden bg-[var(--color-ink)] text-[var(--ink-text)]'>
                    <span
                        aria-hidden="true"
                        className='pointer-events-none absolute bottom-[-40px] left-1/2 -translate-x-1/2 whitespace-nowrap font-display text-[110px] leading-none text-[var(--color-accent)] opacity-[0.07] md:text-[220px]'
                    >
                        FresherAI
                    </span>

                    <div className='relative mx-auto max-w-[720px] px-[var(--space-4)] py-[var(--space-12)] text-center md:py-[92px]'>
                        <h2 className='m-0 mb-[var(--space-4)] font-display text-[30px] font-normal leading-[1.15] md:text-[40px]'>
                            Your first interview is the practice one.
                        </h2>
                        {/* The design said "Nothing is charged until an answer is actually marked". An
                            interview is charged when its questions are generated, before any answer. */}
                        <p className='mx-auto m-0 mb-[var(--space-6)] max-w-[52ch] text-[16px] leading-[1.75] text-[rgba(243,242,242,0.78)]'>
                            Sign in and use your starting balance. Anything that fails is refunded in full, automatically.
                        </p>
                        <button type="button" onClick={openLogin} className={`${INK_BUTTON} min-h-[44px] bg-[var(--ink-accent-tint-soft)] px-[var(--space-5)] py-[11px] text-[15px]`}>
                            Continue with Google <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
                        </button>
                        <p className='m-0 mt-[var(--space-4)] text-[12px] text-[var(--ink-text-55)]'>
                            Authentication by Firebase. We never see your password.
                        </p>
                    </div>
                </section>
            </main>

            <footer className='border-t border-[var(--ink-rule)] bg-[var(--color-ink)] text-[var(--ink-text-55)]'>
                <div className='mx-auto flex max-w-[1180px] flex-wrap items-center gap-[var(--space-3)] px-[var(--space-3)] py-[var(--space-5)] text-[12px] md:px-[var(--space-6)]'>
                    <Logo size={20} />
                    <span>FresherAI</span>
                    <span className='flex-1' />
                    <span>© {new Date().getFullYear()} Fresher.AI · All rights reserved</span>
                </div>
            </footer>

            {showLogin && <LoginModel onClose={() => setShowLogin(false)} setUser={setUser} />}
        </div>
    )
}

export default Home
