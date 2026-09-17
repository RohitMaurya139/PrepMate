import { CAPS } from '../../model/schema.js'
import TextAreaField from '../fields/TextAreaField.jsx'

function CourseworkForm({ resume, update }) {
    return (
        <TextAreaField
            label='Relevant coursework'
            rows={3}
            value={resume.coursework}
            maxLength={CAPS.courseworkChars}
            placeholder='Data Structures and Algorithms, Operating Systems, DBMS, Computer Networks'
            hint='Separate subjects with commas, and pick the ones closest to the jobs you are applying for.'
            onChange={(coursework) => update((current) => ({ ...current, coursework }))}
        />
    )
}

export default CourseworkForm
