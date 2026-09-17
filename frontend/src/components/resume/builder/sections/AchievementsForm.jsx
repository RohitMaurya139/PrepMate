import { CAPS } from '../../model/schema.js'
import BulletEditor from '../fields/BulletEditor.jsx'

function AchievementsForm({ resume, update, undo }) {
    return (
        <BulletEditor
            bullets={resume.achievements}
            undo={undo}
            label='Achievements'
            itemName='achievement'
            max={CAPS.entries}
            placeholder='First place among 120 teams at the Smart India Hackathon 2024 regional round'
            hint='One achievement per line, with a number where you have one: a rank, a score or how many took part.'
            onChange={(updater) => update((current) => ({ ...current, achievements: updater(current.achievements) }))}
        />
    )
}

export default AchievementsForm
