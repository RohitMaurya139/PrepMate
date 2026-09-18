import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useDispatch } from 'react-redux'

import { getCurrentUser } from './apis/user.api'
import { getResume } from './apis/resume.api'
import { setResume } from './redux/resumeSlice'
import { setSessionExpiredHandler } from './utils/axios'

// Route-level code splitting: the app used to ship as a single 1 MB bundle, so
// even the landing page downloaded every page, chart and editor up front.
const Home = lazy(() => import('./pages/Home'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Scorer = lazy(() => import('./pages/Scorer'))
const JdMatch = lazy(() => import('./pages/JdMatch'))
const ResumeBuilder = lazy(() => import('./pages/ResumeBuilder'))
const InterviewStart = lazy(() => import('./pages/InterviewStart'))
const InterviewPage = lazy(() => import('./pages/InterviewPage'))
const InterviewReport = lazy(() => import('./pages/InterviewReport'))
const Roadmap = lazy(() => import('./pages/Roadmap'))
const Billing = lazy(() => import('./pages/Billing'))

/** A 2px accent rule across the top of the paper, pulsing like the skeletons while a page loads. */
function LoadingBar() {
  return (
    <div className="fixed inset-0 z-[9999] bg-[var(--color-paper)]" role="progressbar" aria-label="Loading">
      <div className="h-[2px] w-full bg-[var(--color-accent)] [animation:skeletonPulse_1.6s_ease-in-out_infinite]" />
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const dispatch = useDispatch()

  // Whose resume is in the store, so a sign-in knows whether to fetch one.
  const resumeOwner = useRef(null)
  const userId = user?.userId

  const loadResume = useCallback(async (id) => {
    resumeOwner.current = id

    try {
      const result = await getResume()

      // Drop a response that arrives after the user changed (a sign-out, or
      // another account signing in): it would hand one user's resume to the next.
      if (resumeOwner.current === id) dispatch(setResume(result?.data ?? null))
    } catch {
      // A missing or unreadable resume must not block the whole app.
      if (resumeOwner.current === id) dispatch(setResume(null))
    }
  }, [dispatch])

  useEffect(() => {
    let cancelled = false

    const bootstrap = async () => {
      const data = await getCurrentUser()

      // Only look for a resume once somebody is signed in: fetching it
      // unconditionally fired a guaranteed 401 on every anonymous page load.
      if (data?.user) await loadResume(data.user.userId)

      if (cancelled) return

      setUser(data?.user ?? null)
      setLoading(false)
    }

    bootstrap()

    return () => {
      cancelled = true
    }
  }, [loadResume])

  /**
   * A sign-in after the first load (the Google popup) needs that user's
   * resume. It used to be fetched only while bootstrapping, so the interview
   * and scorer pages showed no resume until a manual reload.
   */
  useEffect(() => {
    if (userId && resumeOwner.current !== userId) loadResume(userId)
  }, [userId, loadResume])

  /** Clear client state on sign-out so the next user never sees stale data. */
  const handleSignOut = useCallback(() => {
    resumeOwner.current = null
    setUser(null)
    dispatch(setResume(null))
  }, [dispatch])

  // A session that expires mid-use signs the user out locally; protected
  // routes then return them to the landing page instead of failing on every call.
  useEffect(() => {
    setSessionExpiredHandler(handleSignOut)
    return () => setSessionExpiredHandler(null)
  }, [handleSignOut])

  if (loading) return <LoadingBar />

  const protectedRoute = (element) => (user ? element : <Navigate to="/" replace />)

  return (
    <Suspense fallback={<LoadingBar />}>
      <Routes>
        <Route
          path="/"
          element={user ? <Navigate to="/dashboard" replace /> : <Home setUser={setUser} />}
        />

        <Route
          path="/dashboard"
          element={protectedRoute(<Dashboard user={user} setUser={setUser} onSignOut={handleSignOut} />)}
        />

        <Route path="/scorer" element={protectedRoute(<Scorer user={user} setUser={setUser} onSignOut={handleSignOut} />)} />

        <Route path="/jd-match" element={protectedRoute(<JdMatch user={user} setUser={setUser} onSignOut={handleSignOut} />)} />

        <Route path="/resume" element={protectedRoute(<ResumeBuilder user={user} setUser={setUser} onSignOut={handleSignOut} />)} />

        <Route path="/interview" element={protectedRoute(<InterviewStart user={user} setUser={setUser} onSignOut={handleSignOut} />)} />

        <Route path="/interview/:id" element={protectedRoute(<InterviewPage user={user} setUser={setUser} onSignOut={handleSignOut} />)} />

        <Route
          path="/interview/:id/report"
          element={protectedRoute(<InterviewReport user={user} setUser={setUser} onSignOut={handleSignOut} />)}
        />

        <Route path="/roadmap" element={protectedRoute(<Roadmap user={user} setUser={setUser} onSignOut={handleSignOut} />)} />

        <Route path="/billing" element={protectedRoute(<Billing user={user} setUser={setUser} onSignOut={handleSignOut} />)} />

        {/* Anything else goes home rather than rendering a blank page. */}
        <Route path="*" element={<Navigate to={user ? '/dashboard' : '/'} replace />} />
      </Routes>
    </Suspense>
  )
}

export default App
