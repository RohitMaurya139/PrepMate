import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Step3report from '../components/interview/Step3report'
import { getInterview } from '../apis/interview.api'
import { errorMessage } from '../utils/axios'

function InterviewReport({ user, setUser }) {
  const { id } = useParams()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [report, setReport] = useState(null)
  const [error, setError] = useState("")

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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07000F] flex items-center justify-center">
        <div className="w-12 h-12 rounded-full border-4 border-white/20 border-t-white animate-spin" />
      </div>
    )
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-[#07000F] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-sm text-white/70">{error || "This report is unavailable."}</p>
        <button
          onClick={() => navigate("/dashboard")}
          className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-black"
        >
          Back to dashboard
        </button>
      </div>
    )
  }

  return <Step3report user={user} setUser={setUser} report={report} />
}

export default InterviewReport
