import { CAPS } from '../../model/schema.js'
import AiAssist from '../ai/AiAssist.jsx'
import TextAreaField from '../fields/TextAreaField.jsx'
import { applyText, summaryContext } from './sectionHelpers.js'

const wordCount = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0)

function SummaryForm({ resume, update, undo, assist, assistCost }) {
    const words = wordCount(resume.summary)

    return (
        <TextAreaField
            label='Professional summary'
            rows={6}
            value={resume.summary}
            maxLength={CAPS.summaryChars}
            onChange={(summary) => update((current) => ({ ...current, summary }))}
            placeholder='Computer Science graduate with hands-on experience building full-stack web applications…'
            hint={`${words} ${words === 1 ? 'word' : 'words'}. Two to four sentences (30–80 words) read best. Leave it empty to skip this section.`}
        >
            <AiAssist
                assist={assist}
                assistKey='summary'
                section='summary'
                text={resume.summary}
                context={summaryContext(resume)}
                targetRole={resume.targetRole}
                cost={assistCost}
                onApply={(text) => applyText({ resume, update, undo, field: 'summary', text })}
            />
        </TextAreaField>
    )
}

export default SummaryForm
