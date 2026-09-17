import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getInterview } from '../apis/interview.api'
import { errorMessage } from '../utils/axios'
import Step2interview from '../components/interview/Step2interview'

function InterviewPage({ user }) {
  const { id } = useParams()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [interview, setInterview] = useState(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false

    const fetchInterview = async () => {
      try {
        const response = await getInterview(id)
        const data = response?.interview

        // The API used to swallow failures and return null, so this line read
        // `.status` off undefined and took the whole page down.
        if (!data) throw new Error("This interview could not be found.")

        if (cancelled) return

        if (data.status === "completed") {
          navigate(`/interview/${id}/report`, { replace: true })
          return
        }

        setInterview(data)
      } catch (fetchError) {
        if (!cancelled) setError(errorMessage(fetchError, "Could not load this interview."))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchInterview()

    return () => { cancelled = true }
  }, [id, navigate])

  // The room is the one screen that is entirely ink, so its own waiting and
  // failure states sit on ink too rather than flashing a different ground.
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-ink)] px-[var(--space-4)]">
        <p className="text-[13px] uppercase tracking-[0.1em] text-[var(--color-accent-300)]">
          Setting up the room…
        </p>
      </div>
    )
  }

  if (error || !interview) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-[var(--space-4)] bg-[var(--color-ink)] px-[var(--space-4)] text-center">
        <p className="max-w-[44ch] text-[15px] leading-[1.7] text-[var(--ink-text-78)]">
          {error || "This interview is unavailable."}
        </p>
        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          className="cursor-pointer rounded-[4px] border border-[var(--color-accent-500)] px-[var(--space-4)] py-[var(--space-2)] font-display text-[14px] text-[var(--color-accent-200)] hover:bg-[var(--ink-accent-tint)]"
        >
          Back to dashboard
        </button>
      </div>
    )
  }

  return (
    <Step2interview
      interviewData={{
        interviewId: interview._id,
        currentQuestion: interview.currentQuestion,
        totalQuestions: interview.questions.length,
        question: interview.questions[interview.currentQuestion],
        // The header names the interview: its type, the role, and the current
        // question's difficulty as a chip.
        role: interview.role,
        type: interview.type,
      }}
      user={user}
    />
  )
}

export default InterviewPage
