import { motion } from "motion/react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

/**
 * Overall interview score over time, one line per interview type.
 *
 * Colours are categorical slots 1-2 of the dataviz reference palette, stepped
 * for the dark card and validated with its palette script (all checks pass:
 * CVD ΔE 26.8, >= 3:1 against the card). Marks follow the same spec: 2px lines,
 * 8px dots with a 2px surface ring, solid hairline grid, a crosshair tooltip and
 * a table view so no value needs hovering.
 *
 * The x axis is real time, so gaps between interviews read honestly. Only the
 * series that owns the newest point gets a direct end label -- any other
 * series ends mid-plot, where its label would sit on top of the other line --
 * and the legend carries every series' latest score instead.
 */

/** The dashboard card: black at 90% over the white page. */
const SURFACE = "#1a1a1a"

const SERIES = [
    { key: "technical", label: "Technical", color: "#3987e5" },
    { key: "hr", label: "HR", color: "#d95926" },
]

const INK = { secondary: "#c3c2b7", muted: "#898781" }
const GRIDLINE = "#2c2c2a"
const BASELINE = "#383835"

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

const formatDate = (value) =>
    new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short" })

const formatDateTime = (value) =>
    new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })

function TrendTooltip({ active, payload }) {
    if (!active || !payload?.length) return null

    const row = payload[0].payload
    const series = SERIES.find((item) => item.key === row.type)

    // The value leads; the series and context follow.
    return (
        <div className='rounded-lg border border-white/10 bg-[#0A0A0A]/95 px-3 py-2 text-xs shadow-2xl'>
            <p className='text-sm font-semibold text-white'>
                {row.score}<span className='font-normal text-white/40'>/100</span>
            </p>
            <p className='mt-1 flex items-center gap-1.5 text-white/65'>
                <span className='inline-block h-0.5 w-3 rounded-full' style={{ backgroundColor: series?.color }} aria-hidden="true" />
                {series?.label} · {row.role}
            </p>
            <p className='mt-0.5 text-white/40'>{formatDateTime(row.time)}</p>
        </div>
    )
}

/** A label beside one point, in text ink rather than the series colour. */
const endLabel = (lastIndex, text) => {
    const EndLabel = ({ x, y, index }) =>
        index === lastIndex ? (
            <text x={x + 9} y={y} dy={4} fill={INK.secondary} fontSize={11}>
                {text}
            </text>
        ) : null

    return EndLabel
}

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
        <motion.figure
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className='relative m-0 overflow-hidden rounded-xl border border-white/10 bg-[#000000]/90 p-3 md:p-4 shadow-[0_8px_32px_rgba(0,0,0,0.18)]'>

            <figcaption className='sr-only'>
                Overall score across {rows.length} completed interviews. Latest {newest?.score} out of 100, best {best}.
            </figcaption>

            {/* A legend whenever there are two series; one series is named by the section title. */}
            {series.length > 1 && (
                <ul className='mb-2 flex flex-wrap gap-4 text-xs text-white/65' aria-label="Legend">
                    {series.map((item) => (
                        <li key={item.key} className='flex items-center gap-1.5'>
                            <span className='inline-block h-0.5 w-4 rounded-full' style={{ backgroundColor: item.color }} aria-hidden="true" />
                            {item.label}
                            <span className='text-white/40'>· latest {item.latest}</span>
                        </li>
                    ))}
                </ul>
            )}

            <ResponsiveContainer width="100%" height={220}>
                <LineChart data={rows} margin={{ top: 12, right: 72, bottom: 4, left: 0 }}>
                    <CartesianGrid stroke={GRIDLINE} vertical={false} />

                    <XAxis
                        dataKey="time"
                        type="number"
                        scale="time"
                        domain={domain}
                        tickFormatter={tickFormatter}
                        stroke={BASELINE}
                        tick={{ fill: INK.muted, fontSize: 10 }}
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
                        tick={{ fill: INK.muted, fontSize: 10 }}
                    />

                    <Tooltip
                        content={<TrendTooltip />}
                        cursor={{ stroke: "rgba(255,255,255,0.25)", strokeWidth: 1 }}
                    />

                    {series.map((item) => (
                        <Line
                            key={item.key}
                            type="linear"
                            dataKey={item.key}
                            name={item.label}
                            stroke={item.color}
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            connectNulls
                            dot={{ r: 4, fill: item.color, stroke: SURFACE, strokeWidth: 2 }}
                            activeDot={{ r: 5, fill: item.color, stroke: SURFACE, strokeWidth: 2 }}
                            label={item.key === newest?.type ? endLabel(item.lastIndex, `${item.label} ${item.latest}`) : false}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>

            <details className='mt-2 text-xs text-white/60'>
                <summary className='cursor-pointer select-none hover:text-white'>View as table</summary>

                <div className='mt-2 max-h-48 overflow-auto'>
                    <table className='w-full text-left'>
                        <thead className='text-white/40'>
                            <tr>
                                <th scope="col" className='py-1 pr-3 font-medium'>Date</th>
                                <th scope="col" className='py-1 pr-3 font-medium'>Type</th>
                                <th scope="col" className='py-1 pr-3 font-medium'>Role</th>
                                <th scope="col" className='py-1 text-right font-medium'>Score</th>
                            </tr>
                        </thead>
                        <tbody className='text-white/75 [font-variant-numeric:tabular-nums]'>
                            {[...rows].reverse().map((row) => (
                                <tr key={row.index} className='border-t border-white/5'>
                                    <td className='py-1 pr-3'>{formatDate(row.time)}</td>
                                    <td className='py-1 pr-3'>{row.type === "hr" ? "HR" : "Technical"}</td>
                                    <td className='py-1 pr-3'>{row.role}</td>
                                    <td className='py-1 text-right'>{row.score}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </motion.figure>
    )
}

export default ScoreTrend
