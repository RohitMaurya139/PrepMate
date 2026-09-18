import AppShell from '../components/AppShell'
import Step1setup from '../components/interview/Step1setup'

function InterviewStart({ user, setUser, onSignOut }) {
  return (
    <AppShell user={user} onSignOut={onSignOut ?? (() => setUser(null))}>
      <Step1setup user={user} setUser={setUser} />
    </AppShell>
  )
}

export default InterviewStart
