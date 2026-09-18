/**
 * The dashboard's derived copy: the greeting, the one-sentence summary, the
 * best-result figure and the trend's date range. Derived from data the page
 * already loads — nothing here is fetched. Pure, so it can be unit tested.
 */

/** Below this a skill is called out in the summary. */
export const WEAK_SKILL_THRESHOLD = 70

const WORDS = [
    "zero", "one", "two", "three", "four", "five", "six",
    "seven", "eight", "nine", "ten", "eleven", "twelve",
]

/** Small counts read better as words in a sentence ("See all nine"). */
export const numberWord = (value) => WORDS[value] ?? String(value)

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1)

export const greetingFor = (date = new Date()) => {
    const hour = date.getHours()

    if (hour < 12) return "Good morning"
    if (hour < 18) return "Good afternoon"
    return "Good evening"
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/**
 * "15 Sep", built by hand: Intl's en-GB spells September "Sept", and the
 * default locale puts the month first, so the chart and the list disagreed.
 */
export const shortDate = (value) => {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? "" : `${date.getDate()} ${MONTHS[date.getMonth()]}`
}

/** "Tuesday, 17 September", as the design writes it — with the comma Intl leaves out. */
export const longDate = (date = new Date()) => {
    const weekday = date.toLocaleDateString("en-GB", { weekday: "long" })
    const dayMonth = date.toLocaleDateString("en-GB", { day: "numeric", month: "long" })
    return `${weekday}, ${dayMonth}`
}

/** When an interview finished, which is when its score was written. */
const finishedAt = (interview) => new Date(interview.updatedAt ?? interview.createdAt).getTime()

/**
 * Figures from the completed interviews, oldest first.
 *
 * Read from the full interview list rather than the trend, because the trend
 * is capped at the twenty newest points: for anyone past twenty interviews,
 * the trend's first point is not their first interview.
 */
export const resultFigures = (interviews = []) => {
    const done = interviews
        .filter((interview) => interview?.status === "completed")
        .sort((a, b) => finishedAt(a) - finishedAt(b))

    if (!done.length) return { count: 0, best: null, first: null, latest: null, latestType: null }

    const scores = done.map((interview) => Number(interview.overallScore) || 0)

    return {
        count: done.length,
        best: Math.max(...scores),
        first: scores[0],
        latest: scores.at(-1),
        latestType: done.at(-1).type,
    }
}

/** The line under "Best result". */
export const bestResultNote = ({ count, best, first }) => {
    if (!count) return "Finish an interview to set one"
    if (count === 1) return "Your only completed interview"
    if (best > first) return `Up ${best - first} since your first`
    return "Level with your first"
}

/**
 * The single most useful fact, top right of the page: the last score, then
 * the weakest skills for that interview's type.
 */
export const summarySentence = ({ interviews = [], technicalData = [], hrData = [] }) => {
    const { latest, latestType } = resultFigures(interviews)

    if (latest === null) return ""

    const lead = `Your last interview scored ${latest}.`
    const skills = (latestType === "hr" ? hrData : technicalData) ?? []

    if (!skills.length) return lead

    const weak = skills
        .filter((item) => Number.isFinite(item?.score) && item.score < WEAK_SKILL_THRESHOLD)
        .sort((a, b) => a.score - b.score)

    if (!weak.length) return `${lead} Every skill sits at ${WEAK_SKILL_THRESHOLD} or above.`

    const names = weak.slice(0, 2).map((item) => String(item.skill).toLowerCase())

    if (weak.length === 1) return `${lead} One skill still sits below ${WEAK_SKILL_THRESHOLD} — ${names[0]}.`

    const tail = weak.length === 2 ? `${names[0]} and ${names[1]}` : `the weakest are ${names[0]} and ${names[1]}`

    return `${lead} ${capitalise(numberWord(weak.length))} of the ${numberWord(skills.length)} skills still sit below ${WEAK_SKILL_THRESHOLD} — ${tail}.`
}

const monthOf = (value) => new Date(value).toLocaleDateString("en-GB", { month: "long" })

/** "Six completed interviews · May to September", beside the trend heading. */
export const trendRange = (trend = []) => {
    const dated = trend
        .map((point) => new Date(point.date).getTime())
        .filter(Number.isFinite)
        .sort((a, b) => a - b)

    if (!dated.length) return ""

    const count = `${capitalise(numberWord(dated.length))} completed interview${dated.length === 1 ? "" : "s"}`
    const from = monthOf(dated[0])
    const to = monthOf(dated.at(-1))

    return from === to ? `${count} · ${from}` : `${count} · ${from} to ${to}`
}
