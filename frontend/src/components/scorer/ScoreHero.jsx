import { FiTarget } from 'react-icons/fi'
import ScoreRing from '../ScoreRing'
import { deltaLabel, formatDay, scoreDelta } from './reportView'

/** One colour per band, bright enough for the black card. The band name is always shown too. */
const BAND_COLOURS = {
    "Interview-ready": "#a78bfa",
    Good: "#34d399",
    "Getting there": "#fbbf24",
    "Needs work": "#f87171",
}

function Stat({ label, value, note }) {
    return (
        <div className='rounded-xl border border-white/10 px-3.5 py-2.5'>
            <p className='text-xs text-white/60'>{label}</p>
            <p className='mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xl font-bold text-white'>
                {value}
                {note && <span className='text-xs font-semibold text-violet-300'>{note}</span>}
            </p>
        </div>
    )
}

/** The one dark, lifted card on the page: score, band, verdict and what fixing buys. */
function ScoreHero({ report }) {
    const delta = scoreDelta(report)
    const gain = report.projectedScore - report.score
    const hasStats = gain > 0 || Boolean(delta)

    return (
        <section aria-labelledby="score-heading"
            className='grid gap-5 rounded-2xl bg-[#0A0A0A] p-5 text-white sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:p-6 lg:grid-cols-[auto_minmax(0,1fr)_auto]'>
            <div className='justify-self-start'>
                <ScoreRing score={report.score} label="Resume score" color={BAND_COLOURS[report.band]} />
            </div>

            <div className='min-w-0'>
                <h2 id="score-heading" className='flex flex-wrap items-baseline gap-x-3 gap-y-1 text-2xl font-bold'>
                    {report.band}
                    <span className='text-sm font-medium text-white/60'>{report.score} out of 100</span>
                </h2>
                {report.verdict && <p className='mt-2 max-w-prose text-sm leading-6 text-white/75'>{report.verdict}</p>}
                {report.targetRole && (
                    <p className='mt-3 flex flex-wrap items-center gap-1.5 text-xs text-white/60'>
                        <FiTarget aria-hidden="true" />
                        Marked for <span className='font-semibold text-white'>{report.targetRole}</span>
                    </p>
                )}
            </div>

            {hasStats && (
                <div className='grid grid-cols-2 gap-2.5 sm:col-span-2 lg:col-span-1 lg:min-w-44 lg:grid-cols-1'>
                    {gain > 0 && <Stat label="If you fix the top 5" value={report.projectedScore} note={`+${gain} marks`} />}
                    {delta && (
                        <Stat
                            label={`Last upload${formatDay(delta.analysedAt) ? ` · ${formatDay(delta.analysedAt)}` : ""}`}
                            value={delta.previousScore}
                            note={deltaLabel(delta)}
                        />
                    )}
                </div>
            )}
        </section>
    )
}

export default ScoreHero
