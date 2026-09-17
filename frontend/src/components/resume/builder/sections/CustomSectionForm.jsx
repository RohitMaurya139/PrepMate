import { customSectionFor } from '../../model/layout.js'
import { updateAt } from '../../model/paths.js'
import { CAPS } from '../../model/schema.js'
import BulletEditor from '../fields/BulletEditor.jsx'
import TextField from '../fields/TextField.jsx'

function CustomSectionForm({ resume, sectionKey, update, undo }) {
    const section = customSectionFor(resume, sectionKey)

    if (!section) return null

    const ref = { section: 'customSections', entryId: section.id }

    return (
        <div className='flex flex-col gap-4'>
            <TextField
                label='Section title'
                value={section.title}
                maxLength={CAPS.headingChars}
                placeholder='Languages'
                hint='Printed as the heading, like “Languages”, “Volunteering” or “Publications”.'
                onChange={(title) => update((current) => updateAt(current, ref, (item) => ({ ...item, title })))}
            />

            <BulletEditor
                bullets={section.items}
                undo={undo}
                label='Items'
                itemName='item'
                max={CAPS.customItems}
                placeholder='English (fluent), Hindi (native), Marathi (conversational)'
                onChange={(updater) => update((current) => updateAt(current, ref, (item) => ({ ...item, items: updater(item.items) })))}
            />
        </div>
    )
}

export default CustomSectionForm
