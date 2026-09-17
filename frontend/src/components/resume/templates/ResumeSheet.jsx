import { formatDate, formatRange } from '../model/dates.js'
import { customSectionFor, sectionLabel, visibleSections } from '../model/layout.js'
import { projectLinks, safeHref } from '../model/links.js'
import { sheetVars } from '../model/print.js'
import { clean, joined, scoreText } from '../model/text.js'
import { Bullets, ContactLine, EntryRow, LinkList, Section } from './parts.jsx'
import { templateFor } from './registry.js'

const title = (text) => <strong className='rt-entry-title'>{text}</strong>

/** "Title — detail" on one line, for the inline layout. */
const withDetail = (main, detail) => (
    <>
        {title(main)}
        {detail ? <span className='rt-entry-org'> — {detail}</span> : null}
    </>
)

function EducationEntry({ entry, layout }) {
    const degree = joined([entry.degree, entry.field], ' in ')
    const institution = clean(entry.institution)
    const place = joined([entry.institution, entry.location], ', ')
    const dates = formatRange(entry, { education: true })
    const score = scoreText(entry)

    if (!degree && !place) return null

    if (layout === 'stacked') {
        return (
            <div className='rt-entry'>
                <EntryRow left={title(institution || degree)} right={clean(entry.location)} />
                <EntryRow className='rt-entry-sub' left={joined([institution ? degree : '', score], ' · ')} right={dates} />
            </div>
        )
    }

    if (layout === 'inline') {
        return (
            <div className='rt-entry'>
                <EntryRow left={withDetail(degree || place, joined([degree ? place : '', score], ' · '))} right={dates} />
            </div>
        )
    }

    return (
        <div className='rt-entry'>
            <EntryRow left={title(degree || place)} right={dates} />
            <EntryRow className='rt-entry-sub' left={degree ? place : ''} right={score} />
        </div>
    )
}

/** Work experience, and positions of responsibility, which read the same way. */
function RoleEntry({ entry, organisation, layout }) {
    const role = clean(entry.role)
    const org = clean(organisation)
    const location = clean(entry.location)
    const where = joined([org, location], ', ')
    const dates = formatRange(entry)

    if (!role && !org) return null

    if (layout === 'stacked') {
        return (
            <div className='rt-entry'>
                <EntryRow left={title(org || role)} right={location} />
                <EntryRow className='rt-entry-sub' left={org ? role : ''} right={dates} />
                <Bullets items={entry.bullets} />
            </div>
        )
    }

    if (layout === 'inline') {
        return (
            <div className='rt-entry'>
                <EntryRow left={withDetail(role || where, role ? where : '')} right={dates} />
                <Bullets items={entry.bullets} />
            </div>
        )
    }

    return (
        <div className='rt-entry'>
            <EntryRow left={title(role || where)} right={dates} />
            <EntryRow className='rt-entry-sub' left={role ? where : ''} />
            <Bullets items={entry.bullets} />
        </div>
    )
}

function ProjectEntry({ project }) {
    const name = clean(project.name)

    if (!name) return null

    const stack = clean(project.techStack)
    const dates = formatRange(project)
    const links = projectLinks(project)
    const linkList = links.length ? <LinkList links={links} /> : null

    return (
        <div className='rt-entry'>
            <EntryRow
                left={<>{title(name)}{stack ? <span className='rt-entry-tech'> | {stack}</span> : null}</>}
                right={dates || linkList}
            />
            {dates && linkList ? <EntryRow className='rt-entry-sub' left={linkList} /> : null}
            <Bullets items={project.bullets} />
        </div>
    )
}

function CertificationEntry({ certification }) {
    const name = clean(certification.name)

    if (!name) return null

    const href = safeHref(certification.link)
    const issuer = clean(certification.issuer)

    return (
        <div className='rt-entry'>
            <EntryRow
                left={<>{href ? <a href={href}>{title(name)}</a> : title(name)}{issuer ? <span className='rt-entry-tech'>, {issuer}</span> : null}</>}
                right={formatDate(certification.date)}
            />
        </div>
    )
}

function SkillLines({ groups }) {
    return groups.map((group) => {
        const skills = group.skills.map(clean).filter(Boolean)
        const label = clean(group.label)

        if (!skills.length) return null

        return (
            <p key={group.id} className='rt-skill-line'>
                {label ? <><strong className='rt-skill-label'>{label}:</strong>{' '}</> : null}
                {skills.join(', ')}
            </p>
        )
    })
}

function SectionBody({ resume, sectionKey, layout }) {
    switch (sectionKey) {
        case 'summary':
            return <p className='rt-summary'>{clean(resume.summary)}</p>
        case 'education':
            return resume.education.map((entry) => <EducationEntry key={entry.id} entry={entry} layout={layout} />)
        case 'skills':
            return <SkillLines groups={resume.skillGroups} />
        case 'experience':
            return resume.experience.map((entry) => (
                <RoleEntry key={entry.id} entry={entry} organisation={entry.company} layout={layout} />
            ))
        case 'projects':
            return resume.projects.map((project) => <ProjectEntry key={project.id} project={project} />)
        case 'certifications':
            return resume.certifications.map((certification) => (
                <CertificationEntry key={certification.id} certification={certification} />
            ))
        case 'achievements':
            return <Bullets items={resume.achievements} />
        case 'positions':
            return resume.positions.map((entry) => (
                <RoleEntry key={entry.id} entry={entry} organisation={entry.organisation} layout={layout} />
            ))
        case 'coursework':
            return <p className='rt-plain'>{clean(resume.coursework)}</p>
        default:
            return <Bullets items={customSectionFor(resume, sectionKey)?.items ?? []} />
    }
}

/**
 * The printable resume: one column of real text, headings and links.
 *
 * `ref` points at `.rt-sheet`, the node that is printed and sent for PDF
 * rendering, so its styling variables sit inline on it.
 */
function ResumeSheet({ resume, ref }) {
    const template = templateFor(resume.settings.template)
    const name = clean(resume.contact.name)

    return (
        <div ref={ref} className={`rt-sheet rt-t-${template.id}`} style={sheetVars(resume.settings)}>
            <header className='rt-header'>
                {name ? <h1 className='rt-name'>{name}</h1> : <p className='rt-name rt-placeholder'>Your name</p>}
                <ContactLine contact={resume.contact} />
            </header>

            {visibleSections(resume).map((sectionKey) => (
                <Section key={sectionKey} title={sectionLabel(resume, sectionKey)}>
                    <SectionBody resume={resume} sectionKey={sectionKey} layout={template.entryLayout} />
                </Section>
            ))}
        </div>
    )
}

export default ResumeSheet
