import { useState } from 'react'
import { improveBullet } from '../../apis/builder.api'
import { assistResumeSection } from '../../apis/career.api'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'

const IDLE = { busy: false, suggestion: null, error: null }

/** Both endpoints answer with `options`; an older reply with only `improved` counts as one option. */
const suggestionFrom = (data) => {
  const options = Array.isArray(data?.options) && data.options.length ? data.options : data?.improved ? [data.improved] : []

  return options.length ? { options, tips: Array.isArray(data?.tips) ? data.tips : [] } : null
}

/**
 * AI writing suggestions for the resume builder, one entry per key: a section
 * rewrite ("summary", "experience:<id>") or one bullet ("experience:<id>:<bulletId>").
 *
 * The state lives in the builder page rather than in each form section,
 * because the builder swaps sections as the user moves between them. A
 * suggestion held inside its section was lost -- after its coins had been
 * spent -- whenever the user moved on while it was still loading. It now lands
 * here and is waiting when they come back.
 */
export function useAiAssist(onBalance) {
  const [entries, setEntries] = useState({})

  const update = (key, patch) =>
    setEntries((previous) => ({ ...previous, [key]: { ...(previous[key] ?? IDLE), ...patch } }))

  /** `kind` is "section" (POST /assist, 5 coins) or "bullet" (POST /assist/bullet, 2 coins). */
  const run = async (key, request, { kind = 'section' } = {}) => {
    update(key, { busy: true, error: null, suggestion: null })

    try {
      const response = kind === 'bullet' ? await improveBullet(request) : await assistResumeSection(request)
      onBalance(response?.interviewCoin)
      update(key, { busy: false, suggestion: suggestionFrom(response?.data) })
    } catch (assistError) {
      update(key, {
        busy: false,
        error: {
          message: errorMessage(assistError, 'The AI could not help with this right now.'),
          needsCoins: isInsufficientCoins(assistError),
        },
      })
    }
  }

  return {
    stateOf: (key) => entries[key] ?? IDLE,
    run,
    dismiss: (key) => update(key, { suggestion: null }),
  }
}
