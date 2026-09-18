import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { button } from '../components/controls'
import Step3report from '../components/interview/Step3report'
import { standingLine } from '../components/interview/reportStanding'
import { getAllInterviews, getInterview } from '../apis/interview.api'
import { errorMessage } from '../utils/axios'

function InterviewReport({ user, setUser, onSignOut }) {
  const { id } = useParams()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [report, setReport] = useState(null)
  const [error, setError] = useState("")
  const [others, setOthers] = useState(null)

  useEffect(() => {
    let cancelled = false

    const fetchReport = async () => {
      try {
        const response = await getInterview(id)
        const data = response?.interview

        if (!data) throw new Error("This report could not be found.")

        if (cancelled) return

        if (data.status !== "completed") {
          navigate(`/interview/${id}`, { replace: true })
          return
        }

        setReport(data)
      } catch (fetchError) {
        if (!cancelled) setError(errorMessage(fetchError, "Could not load this report."))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchReport()

    return () => { cancelled = true }
  }, [id, navigate])

  /**
   * The band's "Your best of nine · previous best 79" needs the other
   * interviews. The list is cached by the interview service, and a failure
   * here only drops that one line — the report itself does not wait for it.
   */
  useEffect(() => {
    let cancelled = false

    getAllInterviews()
      .then((response) => { if (!cancelled) setOthers(response?.interviews ?? null) })
      .catch(() => { if (!cancelled) setOthers(null) })

    return () => { cancelled = true }
  }, [])

  let content

  if (loading) {
    content = (
      <div aria-busy="true" aria-label="Loading this report">
        <div className='bg-[var(--color-ink)] p-[var(--space-6)] md:p-[var(--space-8)]'>
          <div className='h-[96px] w-[220px] rounded-[2px] bg-[rgba(243,242,242,0.08)]' />
        </div>
        <div className='px-[var(--space-4)] py-[var(--space-8)] md:px-[var(--space-8)]'>
          <div className='skeleton h-[20px] w-[240px]' />
          <div className='skeleton mt-[var(--space-4)] h-[160px] w-full max-w-[1160px]' />
        </div>
      </div>
    )
  } else if (error || !report) {
    content = (
      <div className='mx-auto max-w-[480px] px-[var(--space-4)] pt-[var(--space-10)] text-center'>
        <p role="alert" className='m-0 text-[15px] leading-[1.7] text-[var(--text-70)]'>{error || "This report is unavailable."}</p>
        <button type="button" onClick={() => navigate("/dashboard")} className={`${button("primary", "sm")} mt-[var(--space-3)]`}>
          Back to dashboard
        </button>
      </div>
    )
  } else {
    content = <Step3report report={report} standing={standingLine(report.overallScore, report._id, others)} />
  }

  return (
    <AppShell user={user} onSignOut={onSignOut ?? (() => setUser(null))}>
      {content}
    </AppShell>
  )
}

export default InterviewReport
