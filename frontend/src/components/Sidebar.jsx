import { useEffect, useRef, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import {
    BarChart3,
    ChevronDown,
    FileText,
    Layers,
    LogOut,
    Mic,
    PanelLeft,
    Plus,
    Star,
    Target,
    Wallet,
} from "lucide-react"

/**
 * The application shell's navigation, in three forms driven by one nav model:
 *
 *   variant="full"  248px grouped ink sidebar — the dashboard only
 *   variant="rail"   64px icon rail — every other authenticated screen
 *   under 768px      a five-item bottom bar, not a drawer
 *
 * The balance appears in the account row and nowhere else; the standalone coin
 * card is gone. The interview room and the landing page render no shell at all.
 */

/**
 * Nav groups, in the order the design lists them.
 *
 * "Reports" has no static route of its own — a report lives at
 * /interview/:id/report — so it points at the dashboard's history list, which
 * is the actual index of reports.
 */
const NAV_GROUPS = [
    {
        label: "Prepare",
        items: [
            { label: "Resume builder", path: "/resume", Icon: FileText },
            { label: "Resume scorer", path: "/scorer", Icon: Star },
            { label: "JD match", path: "/jd-match", Icon: Target },
        ],
    },
    {
        label: "Practice",
        items: [
            {
                label: "Mock interviews",
                path: "/interview",
                Icon: Mic,
                // The room, but not a report: those two share the /interview/ prefix.
                current: (path) => path === "/interview" || (path.startsWith("/interview/") && !path.endsWith("/report")),
            },
            {
                label: "Reports",
                path: "/dashboard#interview-history",
                Icon: BarChart3,
                // Only on an actual report. Matching its own base would light this
                // up on the dashboard, since that is where the report list lives.
                current: (path) => path.endsWith("/report"),
            },
        ],
    },
    {
        label: "Grow",
        items: [{ label: "Learning roadmap", path: "/roadmap", Icon: Layers }],
    },
]

const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items)

/** The five the design puts in the phone bottom bar. The scorer is reached from the dashboard. */
const BOTTOM_BAR = [
    { label: "Home", path: "/dashboard", Icon: BarChart3 },
    { label: "Resume", path: "/resume", Icon: FileText },
    { label: "Practise", path: "/interview", Icon: Mic },
    { label: "Match", path: "/jd-match", Icon: Target },
    { label: "Learn", path: "/roadmap", Icon: Layers },
]

const initialsOf = (name) =>
    name
        ? name
              .split(" ")
              .map((part) => part[0])
              .join("")
              .toUpperCase()
              .slice(0, 2)
        : "U"

/** A path is current when the item says so, or when it matches the item's own route. */
const isCurrent = (pathname, item) => {
    if (item.current) return item.current(pathname)

    const base = item.path.split("#")[0]

    return pathname === base || pathname.startsWith(`${base}/`)
}

const LOGO_SQUARE =
    "grid place-items-center rounded-[2px] border border-[var(--color-accent-400)] font-display leading-none text-[var(--color-accent-300)]"

/**
 * The account row: initials, name, balance, and a menu holding the two things
 * that used to be separate controls — the coin card's link to billing and the
 * sign-out button.
 */
function AccountMenu({ user, onLogout, compact = false }) {
    const [open, setOpen] = useState(false)
    const holder = useRef(null)
    const navigate = useNavigate()
    const coins = user?.interviewCoin ?? 0

    useEffect(() => {
        if (!open) return

        const dismiss = (event) => {
            if (event.key === "Escape") return setOpen(false)
            if (event.type === "pointerdown" && !holder.current?.contains(event.target)) setOpen(false)
        }

        window.addEventListener("keydown", dismiss)
        window.addEventListener("pointerdown", dismiss)

        return () => {
            window.removeEventListener("keydown", dismiss)
            window.removeEventListener("pointerdown", dismiss)
        }
    }, [open])

    const menu = open && (
        <div
            role="menu"
            className="absolute bottom-full left-0 z-50 mb-[var(--space-2)] w-[184px] overflow-hidden rounded-[4px] border border-[var(--ink-rule-strong)] bg-[var(--color-ink)]"
        >
            <button
                type="button"
                role="menuitem"
                onClick={() => {
                    setOpen(false)
                    navigate("/billing")
                }}
                className="flex w-full items-center gap-[var(--space-2)] px-[var(--space-3)] py-[var(--space-2)] text-left text-[13px] text-[var(--ink-text-72)] hover:bg-[rgba(243,242,242,0.07)]"
            >
                <Wallet size={15} aria-hidden="true" />
                Coins and billing
            </button>
            <button
                type="button"
                role="menuitem"
                onClick={() => {
                    setOpen(false)
                    onLogout?.()
                }}
                className="flex w-full items-center gap-[var(--space-2)] border-t border-[var(--ink-rule)] px-[var(--space-3)] py-[var(--space-2)] text-left text-[13px] text-[var(--ink-text-72)] hover:bg-[rgba(243,242,242,0.07)]"
            >
                <LogOut size={15} aria-hidden="true" />
                Sign out
            </button>
        </div>
    )

    if (compact) {
        return (
            <div ref={holder} className="relative">
                <button
                    type="button"
                    onClick={() => setOpen((was) => !was)}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    aria-label={`Account · ${coins} coins`}
                    title={`Account · ${coins} coins`}
                    className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[var(--ink-rule-strong)] bg-transparent font-display text-[12px] text-[var(--ink-text)]"
                >
                    {initialsOf(user?.name)}
                </button>
                {menu}
            </div>
        )
    }

    return (
        <div ref={holder} className="relative">
            <button
                type="button"
                onClick={() => setOpen((was) => !was)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Account: ${user?.name ?? "User"}, ${coins} coins`}
                className="flex w-full cursor-pointer items-center gap-[var(--space-2)] rounded-[4px] p-[var(--space-1)] text-left hover:bg-[rgba(243,242,242,0.07)]"
            >
                <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full border border-[var(--ink-rule-strong)] font-display text-[12px]">
                    {initialsOf(user?.name)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[12px] text-[var(--ink-text)]">{user?.name ?? "User"}</span>
                    <span className="tnum text-[11px] text-[var(--color-accent-300)]">{coins} coins</span>
                </span>
                <ChevronDown size={14} className="shrink-0 text-[var(--ink-text-45)]" aria-hidden="true" />
            </button>
            {menu}
        </div>
    )
}

/** The phone bar. Five items, always visible under 768px, with 44px hit targets. */
function BottomBar({ pathname }) {
    return (
        <nav
            aria-label="Main"
            className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 bg-[var(--color-ink)] py-[var(--space-2)] md:hidden"
        >
            {BOTTOM_BAR.map(({ label, path, Icon }) => {
                const current = isCurrent(pathname, { path })

                return (
                    <Link
                        key={path}
                        to={path}
                        aria-label={label}
                        aria-current={current ? "page" : undefined}
                        className={`grid min-h-[44px] place-items-center gap-[3px] ${
                            current ? "text-[var(--color-accent-300)]" : "text-[var(--ink-text-55)]"
                        }`}
                    >
                        <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                        <span className="text-[9px] tracking-[0.04em]">{label}</span>
                    </Link>
                )
            })}
        </nav>
    )
}

function Sidebar({ user, onNewInterview, onLogout, variant = "rail", sidebarOpen = true, setSidebarOpen }) {
    const { pathname } = useLocation()

    // The collapsed full sidebar *is* the rail, so there is one 64px form.
    const rail = variant === "rail" || !sidebarOpen

    if (rail) {
        return (
            <>
                <aside
                    className="sticky top-0 hidden h-screen flex-col items-center gap-[var(--space-4)] bg-[var(--color-ink)] py-[var(--space-4)] md:flex"
                    style={{ color: "var(--ink-text)" }}
                >
                    {setSidebarOpen && variant === "full" ? (
                        <button
                            type="button"
                            onClick={() => setSidebarOpen(true)}
                            aria-label="Expand sidebar"
                            title="Expand sidebar"
                            className={`${LOGO_SQUARE} h-7 w-7 cursor-pointer text-[16px]`}
                        >
                            F
                        </button>
                    ) : (
                        <Link to="/dashboard" aria-label="FresherAI" className={`${LOGO_SQUARE} h-7 w-7 text-[16px]`}>
                            F
                        </Link>
                    )}

                    <span className="h-px w-6 bg-[rgba(243,242,242,0.16)]" aria-hidden="true" />

                    {NAV_ITEMS.map((item) => {
                        const current = isCurrent(pathname, item)

                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                aria-label={item.label}
                                title={item.label}
                                aria-current={current ? "page" : undefined}
                                className={`grid h-[34px] w-[34px] place-items-center rounded-[4px] ${
                                    current
                                        ? "border border-[var(--color-accent-600)] bg-[var(--ink-accent-tint)] text-[var(--color-accent-200)]"
                                        : "text-[var(--ink-text-60)] hover:bg-[rgba(243,242,242,0.07)]"
                                }`}
                            >
                                <item.Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                            </Link>
                        )
                    })}

                    <span className="flex-1" aria-hidden="true" />

                    <AccountMenu user={user} onLogout={onLogout} compact />
                </aside>

                <BottomBar pathname={pathname} />
            </>
        )
    }

    return (
        <>
            <aside
                className="sticky top-0 hidden h-screen w-[248px] flex-col bg-[var(--color-ink)] md:flex"
                style={{ color: "var(--ink-text)" }}
            >
                <div className="flex shrink-0 items-center gap-[var(--space-2)] border-b border-[rgba(243,242,242,0.12)] p-[var(--space-4)]">
                    <span className={`${LOGO_SQUARE} h-[26px] w-[26px] text-[15px]`} aria-hidden="true">
                        F
                    </span>
                    <span className="flex-1 font-display text-[16px] font-semibold tracking-[-0.01em]">FresherAI</span>
                    <button
                        type="button"
                        onClick={() => setSidebarOpen?.(false)}
                        aria-label="Collapse sidebar"
                        title="Collapse sidebar"
                        className="cursor-pointer text-[var(--ink-text-45)] hover:text-[var(--ink-text)]"
                    >
                        <PanelLeft size={15} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                </div>

                <div className="shrink-0 px-[var(--space-3)] pt-[var(--space-4)]">
                    <button
                        type="button"
                        onClick={onNewInterview}
                        className="flex w-full cursor-pointer items-center justify-center gap-[6px] rounded-[4px] border border-[var(--color-accent-600)] bg-[var(--ink-accent-tint-soft)] px-[var(--space-3)] py-[var(--space-2)] font-display text-[13px] text-[var(--color-accent-200)] hover:bg-[var(--ink-accent-tint)]"
                    >
                        <Plus size={14} strokeWidth={1.6} aria-hidden="true" />
                        Start an interview
                    </button>
                </div>

                <nav
                    aria-label="Main"
                    className="flex flex-1 flex-col gap-[var(--space-5)] overflow-auto px-[var(--space-3)] py-[var(--space-5)]"
                >
                    {NAV_GROUPS.map((group) => (
                        <div key={group.label} className="flex flex-col gap-[2px]">
                            <p className="mb-[6px] pl-[var(--space-2)] text-[10px] uppercase tracking-[0.12em] text-[var(--ink-text-38)]">
                                {group.label}
                            </p>
                            {group.items.map((item) => {
                                const current = isCurrent(pathname, item)

                                return (
                                    <Link
                                        key={item.path}
                                        to={item.path}
                                        aria-current={current ? "page" : undefined}
                                        className={`flex items-center gap-[11px] rounded-[4px] px-[var(--space-2)] py-[7px] text-[13px] ${
                                            current
                                                ? "border border-[var(--color-accent-600)] bg-[var(--ink-accent-tint)] text-[var(--color-accent-200)]"
                                                : "text-[var(--ink-text-72)] hover:bg-[rgba(243,242,242,0.07)]"
                                        }`}
                                    >
                                        <item.Icon size={15} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
                                        <span className="truncate">{item.label}</span>
                                    </Link>
                                )
                            })}
                        </div>
                    ))}
                </nav>

                <div className="shrink-0 border-t border-[rgba(243,242,242,0.12)] p-[var(--space-3)]">
                    <AccountMenu user={user} onLogout={onLogout} />
                </div>
            </aside>

            <BottomBar pathname={pathname} />
        </>
    )
}

export default Sidebar
