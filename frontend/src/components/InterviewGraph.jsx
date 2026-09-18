import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';

/**
 * Skill breakdown: one radar per interview type, side by side.
 *
 * Technical is the accent at full strength; HR is the same geometry in ink,
 * dashed. The two are told apart by stroke style as well as colour, so the
 * pair never relies on hue alone.
 *
 * The radius is fixed at 0-100. It used to autoscale to the data, so a
 * candidate averaging 60 everywhere saw a polygon filling the whole chart.
 */
const ACCENT = "#b68235"
const INK = "#201f1d"
const GRID = "rgba(32,31,29,0.12)"
const LABEL = "rgba(32,31,29,0.62)"

const STYLES = {
    technical: {
        stroke: ACCENT,
        fill: ACCENT,
        fillOpacity: 0.12,
        dasharray: undefined,
        dot: ACCENT,
    },
    hr: {
        stroke: "rgba(32,31,29,0.62)",
        fill: INK,
        fillOpacity: 0.07,
        dasharray: "4 3",
        dot: "rgba(32,31,29,0.62)",
    },
}

function SkillTooltip({ active, payload }) {
    if (!active || !payload?.length) return null

    // The value leads, the skill follows.
    return (
        <div className='rounded-[4px] border border-[var(--color-divider)] bg-[var(--color-paper)] px-[var(--space-2)] py-[6px] text-[12px] shadow-[var(--shadow-sm)]'>
            <p className='tnum m-0 font-display text-[15px]'>
                {payload[0]?.value}
                <span className='text-[11px] text-[var(--text-50)]'>/100</span>
            </p>
            <p className='m-0 text-[var(--text-60)]'>{payload[0]?.payload?.skill}</p>
        </div>
    )
}

const describe = (title, data) =>
    `${title} skills: ` +
    [...data]
        .sort((a, b) => b.score - a.score)
        .map((item) => `${String(item.skill).toLowerCase()} ${item.score}`)
        .join(", ")

function RadarFigure({ title, count, data, style }) {
    return (
        <figure className='m-0 rounded-[4px] border border-[var(--color-divider)] bg-[var(--surface-30)] p-[var(--space-4)]'>
            <figcaption className='mb-[var(--space-2)] flex items-baseline justify-between'>
                <span className='font-display text-[17px] font-semibold'>{title}</span>
                <span className='text-[12px] text-[var(--text-55)]'>
                    {count} interview{count === 1 ? "" : "s"}
                </span>
            </figcaption>

            <div className='mx-auto max-w-[360px]' role="img" aria-label={describe(title, data)}>
                <ResponsiveContainer width="100%" height={300}>
                    <RadarChart data={data} cx="50%" cy="50%" outerRadius="70%">
                        <PolarGrid gridType="circle" stroke={GRID} />
                        <PolarRadiusAxis domain={[0, 100]} tickCount={5} tick={false} axisLine={false} />
                        <PolarAngleAxis dataKey="skill" tick={{ fill: LABEL, fontSize: 9.5 }} />
                        <Radar
                            name={title}
                            dataKey="score"
                            stroke={style.stroke}
                            strokeWidth={1.6}
                            strokeDasharray={style.dasharray}
                            fill={style.fill}
                            fillOpacity={style.fillOpacity}
                            dot={{ r: 2.4, fill: style.dot, strokeWidth: 0 }}
                            isAnimationActive={false}
                        />
                        <Tooltip content={<SkillTooltip />} />
                    </RadarChart>
                </ResponsiveContainer>
            </div>
        </figure>
    )
}

function InterviewGraph({ technicalData, hrData, technicalCount, hrCount }) {
    return (
        <div className='grid gap-[var(--space-4)] [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]'>
            <RadarFigure title="Technical" count={technicalCount} data={technicalData} style={STYLES.technical} />
            <RadarFigure title="HR" count={hrCount} data={hrData} style={STYLES.hr} />
        </div>
    )
}

export default InterviewGraph
