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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07000F] flex items-center justify-center">
        <div className="w-12 h-12 rounded-full border-4 border-white/20 border-t-white animate-spin" />
      </div>
    )
  }

  if (error || !interview) {
    return (
      <div className="min-h-screen bg-[#07000F] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-sm text-white/70">{error || "This interview is unavailable."}</p>
        <button
          onClick={() => navigate("/dashboard")}
          className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-black"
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
      }}
      user={user}
    />
  )
}

export default InterviewPage
