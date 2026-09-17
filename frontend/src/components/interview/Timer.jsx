import { Clock } from "lucide-react"

/**
 * The countdown, as a tabular figure in the room's header.
 *
 * This was a circular progress ring in emerald over red text. The redesign
 * makes the remaining time a number you can read at a glance instead — and
 * tabular digits keep it from jittering as the seconds tick down.
 */
const twoDigits = (value) => String(value).padStart(2, "0")

const formatCountdown = (seconds) => {
    const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0

    return `${twoDigits(Math.floor(safe / 60))}:${twoDigits(safe % 60)}`
}

function Timer({ timeLeft }) {
    return (
        <div className="flex items-center gap-[6px]">
            <Clock size={13} strokeWidth={1.5} className="text-[var(--ink-text-50)]" aria-hidden="true" />
            <span
                className="tnum font-display text-[20px] leading-none"
                role="timer"
                aria-live="off"
                aria-label={`${timeLeft} seconds left`}
            >
                {formatCountdown(timeLeft)}
            </span>
            <span className="text-[11px] text-[var(--ink-text-50)]">left</span>
        </div>
    )
}

export default Timer
