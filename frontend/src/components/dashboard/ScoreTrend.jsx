import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { shortDate } from "./dashboardSummary"

/**
 * Overall interview score over time, one line per interview type.
 *
 * Technical is a solid accent line, HR a dashed ink line, so the two are told
 * apart by stroke as well as colour. Marks follow the dataviz spec: 2px lines,
 * 4px dots with a 2px paper ring, a horizontal-only hairline grid, a crosshair
 * tooltip, one direct end label, a legend, and a table view so no value needs
 * hovering.
 *
 * HR is neutral-700 (#605d5d), not the handoff's 55% ink. Against the accent,
 * 55% ink scored a normal-vision ΔE of 12.0 on the dataviz validator — under
 * its 15 floor, so the two lines were hard to tell apart even with full colour
 * vision. neutral-700 passes every check (ΔE 19.7, CVD 17.1), is in the
 * tokens, and is the colour the design already used for the HR dots.
 *
 * The x axis is real time, so gaps between interviews read honestly.
 */

const PAPER = "#f3f2f2"
const ACCENT = "#b68235"
const ACCENT_TEXT = "#7d5411"
const HR_STROKE = "#605d5d"
const HR_DOT = "#605d5d"
const GRID = "rgba(32,31,29,0.12)"
const AXIS_TEXT = "rgba(32,31,29,0.5)"

const SERIES = [
    { key: "technical", label: "Technical", stroke: ACCENT, dot: ACCENT, dash: undefined, labelColor: ACCENT_TEXT },
    { key: "hr", label: "HR", stroke: HR_STROKE, dot: HR_DOT, dash: "5 4", labelColor: "rgba(32,31,29,0.7)" },
]

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

const formatDate = shortDate

const formatDateTime = (value) =>
    new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })

function TrendTooltip({ active, payload }) {
    if (!active || !payload?.length) return null

    const row = payload[0].payload
    const series = SERIES.find((item) => item.key === row.type)

    // The value leads; the series and context follow.
    return (
        <div className='rounded-[4px] border border-[var(--color-divider)] bg-[var(--color-paper)] px-[var(--space-3)] py-[var(--space-2)] text-[12px] shadow-[var(--shadow-sm)]'>
            <p className='tnum m-0 font-display text-[16px]'>
                {row.score}
                <span className='text-[11px] text-[var(--text-50)]'>/100</span>
            </p>
            <p className='m-0 mt-[2px] text-[var(--text-70)]'>
                {series?.label} · {row.role}
            </p>
            <p className='m-0 text-[var(--text-50)]'>{formatDateTime(row.time)}</p>
        </div>
    )
}

/** The latest value beside the last point of the series that owns the newest point. */
const endLabel = (lastIndex, text, color) => {
    const EndLabel = ({ x, y, index }) =>
        index === lastIndex ? (
            <text
                x={x + 10}
                y={y}
                dy={4}
                fill={color}
                fontSize={13}
                fontFamily="Space Grotesk, system-ui, sans-serif"
                style={{ fontFeatureSettings: '"tnum"' }}
            >
                {text}
            </text>
        ) : null

    return EndLabel
}

/** A short line in the series' own stroke, for the legend. */
const Swatch = ({ series }) => (
    <svg width="16" height="4" aria-hidden="true" className="shrink-0">
        <line x1="0" y1="2" x2="16" y2="2" stroke={series.stroke} strokeWidth="2" strokeDasharray={series.dash} />
    </svg>
)

function ScoreTrend({ trend = [] }) {
    const rows = trend
        .map((point) => ({
            time: new Date(point.date).getTime(),
            role: point.role,
            type: point.type,
            score: point.score,
        }))
        .filter((row) => Number.isFinite(row.time))
        .sort((a, b) => a.time - b.time)
        .map((row, index) => ({
            ...row,
            index,
            technical: row.type === "technical" ? row.score : null,
            hr: row.type === "hr" ? row.score : null,
        }))

    const series = SERIES.map((item) => {
        const lastIndex = rows.findLastIndex((row) => row[item.key] !== null)
        return { ...item, lastIndex, latest: lastIndex === -1 ? null : rows[lastIndex].score }
    }).filter((item) => item.lastIndex !== -1)

    const newest = rows.at(-1)
    const best = rows.reduce((top, row) => Math.max(top, row.score), 0)

    const first = rows[0]?.time ?? 0
    const last = newest?.time ?? 0

    // A single moment has no width to plot across, so give it some.
    const domain = first === last ? [first - HOUR, last + HOUR] : [first, last]
    const tickFormatter = last - first < 2 * DAY ? formatDateTime : formatDate

    return (
        <figure className='m-0 rounded-[4px] border border-[var(--color-divider)] bg-[var(--surface-30)] px-[var(--space-5)] pb-[var(--space-3)] pt-[var(--space-5)]'>
            <figcaption className='sr-only'>
                Overall score across {rows.length} completed interviews. Latest {newest?.score} out of 100, best {best}.
            </figcaption>

            {/* The legend is always there: every line is named even where it is not labelled. */}
            <ul className='m-0 mb-[var(--space-3)] flex list-none flex-wrap gap-[var(--space-5)] p-0 text-[12px]' aria-label="Legend">
                {series.map((item) => (
                    <li key={item.key} className='inline-flex items-center gap-[6px]'>
                        <Swatch series={item} />
                        {item.label}
                        <span className='tnum text-[var(--text-55)]'>latest {item.latest}</span>
                    </li>
                ))}
            </ul>

            <ResponsiveContainer width="100%" height={220}>
                <LineChart data={rows} margin={{ top: 12, right: 40, bottom: 4, left: 0 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />

                    <XAxis
                        dataKey="time"
                        type="number"
                        scale="time"
                        domain={domain}
                        tickFormatter={tickFormatter}
                        axisLine={false}
                        tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                        tickLine={false}
                        minTickGap={24}
                        padding={{ left: 8, right: 8 }}
                    />

                    <YAxis
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        width={32}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                    />

                    <Tooltip content={<TrendTooltip />} cursor={{ stroke: "rgba(32,31,29,0.25)", strokeWidth: 1 }} />

                    {series.map((item) => (
                        <Line
                            key={item.key}
                            type="linear"
                            dataKey={item.key}
                            name={item.label}
                            stroke={item.stroke}
                            strokeWidth={2}
                            strokeDasharray={item.dash}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            connectNulls
                            isAnimationActive={false}
                            dot={{ r: 4, fill: item.dot, stroke: PAPER, strokeWidth: 2 }}
                            activeDot={{ r: 5, fill: item.dot, stroke: PAPER, strokeWidth: 2 }}
                            label={item.key === newest?.type ? endLabel(item.lastIndex, `${item.latest}`, item.labelColor) : false}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>

            <details className='mt-[var(--space-2)] text-[12px] text-[var(--text-60)]'>
                <summary className='cursor-pointer select-none hover:text-[var(--color-text)]'>View as table</summary>

                <div className='mt-[var(--space-2)] max-h-48 overflow-auto'>
                    <table className='w-full border-collapse text-left'>
                        <thead className='text-[var(--text-55)]'>
                            <tr>
                                <th scope="col" className='border-b border-[var(--color-divider)] py-[6px] pr-[var(--space-3)] text-[11px] font-normal uppercase tracking-[0.08em]'>Date</th>
                                <th scope="col" className='border-b border-[var(--color-divider)] py-[6px] pr-[var(--space-3)] text-[11px] font-normal uppercase tracking-[0.08em]'>Type</th>
                                <th scope="col" className='border-b border-[var(--color-divider)] py-[6px] pr-[var(--space-3)] text-[11px] font-normal uppercase tracking-[0.08em]'>Role</th>
                                <th scope="col" className='border-b border-[var(--color-divider)] py-[6px] text-right text-[11px] font-normal uppercase tracking-[0.08em]'>Score</th>
                            </tr>
                        </thead>
                        <tbody className='text-[var(--color-text)]'>
                            {[...rows].reverse().map((row) => (
                                <tr key={row.index}>
                                    <td className='border-b border-[var(--color-divider)] py-[6px] pr-[var(--space-3)]'>{formatDate(row.time)}</td>
                                    <td className='border-b border-[var(--color-divider)] py-[6px] pr-[var(--space-3)]'>{row.type === "hr" ? "HR" : "Technical"}</td>
                                    <td className='border-b border-[var(--color-divider)] py-[6px] pr-[var(--space-3)]'>{row.role}</td>
                                    <td className='tnum border-b border-[var(--color-divider)] py-[6px] text-right'>{row.score}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </figure>
    )
}

export default ScoreTrend
