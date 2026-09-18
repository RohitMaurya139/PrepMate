import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'

import AppShell from '../components/AppShell'
import SectionHeading from '../components/SectionHeading'
import Statbox from '../components/Statbox'
import InterviewGraph from '../components/InterviewGraph'
import InterviewHistory from '../components/dashboard/InterviewHistory'
import ScoreTrend from '../components/dashboard/ScoreTrend'
import {
  bestResultNote,
  greetingFor,
  longDate,
  resultFigures,
  summarySentence,
  trendRange,
} from '../components/dashboard/dashboardSummary'
import { getAllInterviews } from '../apis/interview.api'
import { usePricing } from '../hooks/usePricing'
import { errorMessage } from '../utils/axios'

const EMPTY_OVERVIEW = {
  stats: { totalInterviews: 0, totalQuestions: 0, completed: 0, averageScore: 0 },
  technicalData: [],
  hrData: [],
  technicalCount: 0,
  hrCount: 0,
  interviews: [],
  trend: [],
}

/** The interview length the empty state quotes: the default, and what setup preselects. */
const FIRST_INTERVIEW_QUESTIONS = 6

/** Holds the real shape of the page while it loads, so nothing jumps when it arrives. */
function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your dashboard">
      <div className='skeleton mt-[var(--space-6)] h-[13px] w-[140px]' />
      <div className='skeleton mt-[var(--space-2)] h-[30px] w-[280px]' />
      <div className='mt-[var(--space-6)] grid rounded-[4px] border border-[var(--color-divider)] [grid-template-columns:repeat(auto-fit,minmax(148px,1fr))]'>
        {[0, 1, 2, 3].map((cell) => (
          <div key={cell} className='border-[var(--color-divider)] px-[var(--space-5)] py-[var(--space-4)] [&:not(:last-child)]:border-r'>
            <div className='skeleton h-[11px] w-[80px]' />
            <div className='skeleton mt-[var(--space-2)] h-[30px] w-[56px]' />
          </div>
        ))}
      </div>
      <div className='mt-[var(--space-8)] h-px bg-[var(--color-divider)]' />
      <div className='skeleton mt-[var(--space-4)] h-[150px] w-full' />
    </div>
  )
}

/** Names what is missing, why, and the one action that fixes it. */
function EmptyDashboard({ cost, balance, onCreate }) {
  const covered = Number.isFinite(cost) && Number.isFinite(balance) && balance >= cost

  return (
    <figure className='relative m-0 mt-[var(--space-6)] overflow-hidden rounded-[4px] border border-[var(--color-divider)] px-[var(--space-6)] py-[var(--space-10)] text-center'>
      <span
        aria-hidden="true"
        className='tnum pointer-events-none block font-display text-[130px] font-normal leading-none text-[var(--color-accent)] opacity-25'
      >
        00
      </span>
      <h2 className='m-0 mb-[6px] text-[21px] font-semibold'>No interviews yet</h2>
      <p className='mx-auto mb-[var(--space-4)] mt-0 max-w-[44ch] text-[14px] leading-[1.7] text-[var(--text-70)]'>
        Your first one takes about twenty minutes
        {Number.isFinite(cost) ? ` and costs ${cost} coins` : ""}
        {covered ? ", which your balance covers" : ""}. The score, the model answers and the trend all start from it.
      </p>
      <button
        type="button"
        onClick={onCreate}
        className='min-h-[44px] cursor-pointer rounded-[4px] border border-[var(--color-accent)] px-[var(--space-4)] py-[var(--space-2)] font-display text-[14px] text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_12%,transparent)]'
      >
        Set up an interview
      </button>
    </figure>
  )
}

/** The history call failed. Everything else on the page is still current. */
function LoadFailure({ message, onRetry }) {
  return (
    <div role="alert" className='mt-[var(--space-6)] flex gap-[var(--space-3)] rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]'>
      <AlertTriangle size={18} strokeWidth={1.5} className='mt-[2px] shrink-0 text-[var(--color-accent-700)]' aria-hidden="true" />
      <div className='min-w-0'>
        <p className='m-0 font-display text-[17px] font-semibold'>Your interview history did not load</p>
        <p className='m-0 mt-[4px] text-[14px] leading-[1.7] text-[var(--text-70)]'>
          The rest of the page is current and nothing was lost. {message}
        </p>
        <div className='mt-[var(--space-3)] flex flex-wrap gap-[var(--space-2)]'>
          <button
            type="button"
            onClick={onRetry}
            className='cursor-pointer rounded-[4px] border border-[var(--color-accent)] px-[var(--space-3)] py-[6px] font-display text-[13px] max-sm:min-h-11 text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_12%,transparent)]'
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className='cursor-pointer rounded-[4px] border border-[var(--color-divider)] px-[var(--space-3)] py-[6px] font-display text-[13px] max-sm:min-h-11 hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)]'
          >
            Reload the page
          </button>
        </div>
      </div>
    </div>
  )
}

function Dashboard({ user, setUser, onSignOut }) {
  const [overview, setOverview] = useState(EMPTY_OVERVIEW)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState("")
  const [attempt, setAttempt] = useState(0)

  const navigate = useNavigate()
  const pricing = usePricing()

  useEffect(() => {
    let cancelled = false

    const fetchInterviews = async () => {
      try {
        const response = await getAllInterviews()

        if (cancelled || !response) return

        setOverview({
          stats: response.stats ?? EMPTY_OVERVIEW.stats,
          technicalData: response.technicalData ?? [],
          hrData: response.hrData ?? [],
          technicalCount: response.technicalCount ?? 0,
          hrCount: response.hrCount ?? 0,
          interviews: response.interviews ?? [],
          trend: response.trend ?? [],
        })
        setError("")
      } catch (fetchError) {
        if (!cancelled) setError(errorMessage(fetchError, "Could not load your interview history."))
      } finally {
        if (!cancelled) setLoaded(true)
      }
    }

    fetchInterviews()

    return () => { cancelled = true }
  }, [attempt])

  const retry = () => {
    setLoaded(false)
    setAttempt((count) => count + 1)
  }

  const { stats, trend, interviews } = overview
  const figures = resultFigures(interviews)
  const summary = summarySentence(overview)
  const unfinished = Math.max(0, (stats?.totalInterviews ?? 0) - (stats?.completed ?? 0))
  const firstName = user?.name?.split(" ")[0]
  const firstInterviewCost = pricing["interview-start"]?.coinsByQuestions?.[FIRST_INTERVIEW_QUESTIONS]

  return (
    <AppShell
      user={user}
      variant="full"
      onSignOut={() => (onSignOut ? onSignOut() : setUser(null))}
      mainClassName="px-[var(--space-3)] py-[var(--space-6)] md:px-[var(--space-8)] md:pb-[55px] md:pt-[var(--space-8)]"
    >
      <div className='max-w-[1180px]'>

        <header className='flex flex-wrap items-end justify-between gap-[var(--space-6)] border-b border-[var(--color-divider)] pb-[var(--space-4)]'>
          <div>
            <p className='m-0 mb-[var(--space-1)] text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>
              {longDate()}
            </p>
            <h1 className='m-0 font-display text-[30px] font-normal leading-[1.1] tracking-[-0.02em] sm:text-[38px]'>
              {greetingFor()}{firstName ? `, ${firstName}` : ""}
            </h1>
          </div>
          {summary && (
            <p className='m-0 max-w-[330px] text-[14px] leading-[1.7] text-[var(--text-70)] sm:text-right'>{summary}</p>
          )}
        </header>

        {!loaded ? (
          <DashboardSkeleton />
        ) : error ? (
          <LoadFailure message={error} onRetry={retry} />
        ) : !interviews.length ? (
          <EmptyDashboard
            cost={firstInterviewCost}
            balance={user?.interviewCoin}
            onCreate={() => navigate("/interview")}
          />
        ) : (
          <>
            <section
              aria-label="Your figures"
              className='mt-[var(--space-6)] grid rounded-[4px] border border-[var(--color-divider)] bg-[var(--surface-40)] [grid-template-columns:repeat(auto-fit,minmax(148px,1fr))]'
            >
              <Statbox
                label="Interviews"
                value={stats?.totalInterviews ?? 0}
                sub={`${stats?.completed ?? 0} completed · ${unfinished} unfinished`}
              />
              <Statbox label="Questions answered" value={stats?.totalQuestions ?? 0} sub="Across all interviews" />
              <Statbox
                label="Average score"
                value={Math.round(stats?.averageScore || 0)}
                suffix="/100"
                sub="Completed interviews only"
              />
              <Statbox
                label="Best result"
                value={figures.best ?? "—"}
                suffix={figures.best === null ? undefined : "/100"}
                sub={bestResultNote(figures)}
                accentSub={figures.count > 1 && figures.best > figures.first}
              />
            </section>

            <section aria-labelledby="score-trend-heading" className='mt-[var(--space-8)]'>
              <SectionHeading id="score-trend-heading" title="Score trend" aside={trendRange(trend)} />
              {trend.length >= 2 ? (
                <ScoreTrend trend={trend} />
              ) : (
                <p className='m-0 rounded-[4px] border border-dashed border-[var(--color-divider)] px-[var(--space-4)] py-[var(--space-6)] text-center text-[14px] text-[var(--text-60)]'>
                  Complete at least two interviews to see how your score changes over time.
                </p>
              )}
            </section>

            <section aria-labelledby="skill-breakdown-heading" className='mt-[var(--space-8)]'>
              <SectionHeading id="skill-breakdown-heading" title="Skill breakdown" aside="Averaged per question, out of 100" />
              <InterviewGraph
                technicalData={overview.technicalData}
                technicalCount={overview.technicalCount}
                hrData={overview.hrData}
                hrCount={overview.hrCount}
              />
            </section>

            <InterviewHistory interviews={interviews} />
          </>
        )}
      </div>
    </AppShell>
  )
}

export default Dashboard
