import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from "motion/react"
import { FiSidebar } from 'react-icons/fi'
import Sidebar from '../components/Sidebar'
import Statbox from '../components/Statbox'
import InterviewGraph from '../components/InterviewGraph'
import InterviewHistory from '../components/dashboard/InterviewHistory'
import ScoreTrend from '../components/dashboard/ScoreTrend'
import { getAllInterviews } from '../apis/interview.api'
import { logout } from '../apis/user.api'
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

function SectionHeading({ eyebrow, title, id }) {
  return (
    <div className='mt-6 mb-3 md:mb-4'>
      <p className='text-black/40 text-[10px] font-semibold uppercase tracking-widest mb-1'>{eyebrow}</p>
      <h3 id={id} className='text-[#0A0A0A] font-bold text-sm md:text-base'>{title}</h3>
    </div>
  )
}

function Dashboard({ user, setUser, onSignOut }) {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [moblieOpen, setMoblieOpen] = useState(false)
  const [overview, setOverview] = useState(EMPTY_OVERVIEW)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState("")

  const navigate = useNavigate()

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
      } catch (fetchError) {
        if (!cancelled) setError(errorMessage(fetchError, "Could not load your interview history."))
      } finally {
        if (!cancelled) setLoaded(true)
      }
    }

    fetchInterviews()

    return () => { cancelled = true }
  }, [])

  const handleLogout = async () => {
    try {
      await logout()
    } catch (logoutError) {
      // Even if the call fails, clear local state: the user asked to leave.
      console.error(logoutError)
    } finally {
      onSignOut ? onSignOut() : setUser(null)
      navigate("/")
    }
  }

  const { stats, trend } = overview

  return (
    <div className='bg-white min-h-screen text-[#0A0A0A] font-sans flex'>
      <Sidebar
        user={user}
        onNewInterview={() => navigate("/interview")}
        onLogout={handleLogout}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        moblieOpen={moblieOpen}
        setMoblieOpen={setMoblieOpen}
      />

      <motion.main className={`flex-1 min-w-0 min-h-screen px-3 sm:px-4 md:px-6 py-4 md:py-6 transition-all duration-300 ${sidebarOpen ? "md:ml-[260px]" : "md:ml-[72px]"
        }`}>

        <div className='flex items-center justify-between mb-5 md:mb-6'>
          <div className='flex items-center gap-2.5'>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setMoblieOpen(true)}
              aria-label="Open menu"
              title="Open menu"
              className='md:hidden text-black/40 hover:text-[#0A0A0A] transition-colors'>
              <FiSidebar size={17} />
            </motion.button>

            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
            >
              <p className='text-black/40 text-[11px] md:text-xs font-medium mb-0.5'>Overview</p>
              <h2 className='text-lg md:text-xl font-bold text-[#0A0A0A]'>Hello, {user?.name?.split(" ")[0]} 👋 </h2>
            </motion.div>
          </div>
        </div>

        <div className='h-px bg-black/8 mb-5 md:mb-6' />

        {error && (
          <p role="alert" className='mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>
            {error}
          </p>
        )}

        <div className='grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 md:gap-3'>
          <Statbox label="Total Interviews" value={stats?.totalInterviews} subHighlight="All Time" sub="Interviews Created" index={0} />
          <Statbox label="Questions Solved" value={stats?.totalQuestions} subHighlight="Answered" sub="Across All Interviews" index={1} />
          <Statbox label="Completed" value={stats?.completed} subHighlight={`${stats?.totalInterviews || 0} Total`} sub="Interviews Finished" index={2} />
          <Statbox label="Average Score" value={`${Math.round(stats?.averageScore || 0)}/100`} subHighlight="Completed Only" sub="Average Performance" index={3} />
        </div>

        <SectionHeading eyebrow="Performance" title="Skill Breakdown" />

        <InterviewGraph
          technicalData={overview.technicalData}
          technicalCount={overview.technicalCount}
          hrData={overview.hrData}
          hrCount={overview.hrCount}
        />

        <SectionHeading eyebrow="Progress" title="Score Trend" id="score-trend-heading" />

        {trend.length >= 2 ? (
          <ScoreTrend trend={trend} />
        ) : (
          <p className='rounded-xl border border-dashed border-black/15 bg-[#F8F9FA] px-4 py-6 text-center text-xs text-black/45'>
            Complete at least two interviews to see how your score changes over time.
          </p>
        )}

        <SectionHeading eyebrow="History" title="Interview History" />

        {loaded ? (
          <InterviewHistory interviews={overview.interviews} onCreate={() => navigate("/interview")} />
        ) : (
          <p className='text-xs text-black/40'>Loading your interviews…</p>
        )}

      </motion.main>
    </div>
  )
}

export default Dashboard
