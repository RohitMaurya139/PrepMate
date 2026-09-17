import { useState } from "react"
import { useNavigate } from "react-router-dom"

import Sidebar from "./Sidebar"
import { logout } from "../apis/user.api"

/**
 * The shell every authenticated screen sits in: the ink column on the left, the
 * page beside it.
 *
 * `variant="full"` gives the dashboard the 248px grouped sidebar, collapsible
 * to the rail. Everything else gets the 64px rail, which is what buys the long
 * documents (scorer report, interview report, roadmap) their width back.
 *
 * The interview room and the landing page deliberately render no shell.
 *
 * Sign-out lives here rather than in each page: it is the same call everywhere
 * and it has to clear client state through onSignOut before navigating.
 */
function AppShell({ user, onSignOut, variant = "rail", children, mainClassName = "" }) {
    const [sidebarOpen, setSidebarOpen] = useState(true)
    const navigate = useNavigate()

    const handleLogout = async () => {
        try {
            await logout()
        } catch {
            // A failed sign-out must still clear this device: the session cookie
            // may already be gone, and leaving the user on a dead session is worse.
        } finally {
            onSignOut?.()
            navigate("/")
        }
    }

    const railWidth = variant === "full" && sidebarOpen ? "248px" : "64px"

    return (
        <div
            className="min-h-screen bg-[var(--color-paper)] text-[var(--color-text)] md:grid"
            style={{ gridTemplateColumns: `${railWidth} minmax(0,1fr)` }}
        >
            <Sidebar
                user={user}
                variant={variant}
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
                onNewInterview={() => navigate("/interview")}
                onLogout={handleLogout}
            />

            {/* pb clears the phone bottom bar, which is fixed. */}
            <main className={`min-w-0 pb-[72px] md:pb-0 ${mainClassName}`}>{children}</main>
        </div>
    )
}

export default AppShell
