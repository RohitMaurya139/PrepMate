import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSelector } from 'react-redux'
import { ArrowLeft, ArrowRight, Check, Eye, Pencil, RotateCcw, Trash2, Upload } from 'lucide-react'
import '../components/resume/templates/fonts.css'
import '../components/resume/templates/resume.css'
import { scoreDraft, tailorDraft } from '../apis/builder.api'
import AppShell from '../components/AppShell'
import { NOTICE } from '../components/controls'
import DownloadBtn from '../components/resume/DownloadBtn'
import AddSectionMenu from '../components/resume/builder/AddSectionMenu'
import FitReadout from '../components/resume/builder/FitReadout'
import Dialog from '../components/resume/builder/ai/Dialog'
import ScorePanel from '../components/resume/builder/ai/ScorePanel'
import TailorDialog from '../components/resume/builder/ai/TailorDialog'
import ImportBanner from '../components/resume/builder/ImportBanner'
import PreviewPane from '../components/resume/builder/PreviewPane'
import ResumeSwitcher from '../components/resume/builder/ResumeSwitcher'
import SectionHeading from '../components/resume/builder/SectionHeading'
import SectionNav from '../components/resume/builder/SectionNav'
import SyncBanner from '../components/resume/builder/SyncBanner'
import UndoToast from '../components/resume/builder/UndoToast'
import AchievementsForm from '../components/resume/builder/sections/AchievementsForm'
import CertificationsForm from '../components/resume/builder/sections/CertificationsForm'
import ContactForm from '../components/resume/builder/sections/ContactForm'
import CourseworkForm from '../components/resume/builder/sections/CourseworkForm'
import CustomSectionForm from '../components/resume/builder/sections/CustomSectionForm'
import EducationForm from '../components/resume/builder/sections/EducationForm'
import ExperienceForm from '../components/resume/builder/sections/ExperienceForm'
import PositionsForm from '../components/resume/builder/sections/PositionsForm'
import ProjectsForm from '../components/resume/builder/sections/ProjectsForm'
import SkillsForm from '../components/resume/builder/sections/SkillsForm'
import SummaryForm from '../components/resume/builder/sections/SummaryForm'
import { SAVE_STATUS_TEXT } from '../components/resume/builder/savedResumes.js'
import { CONTACT_LABEL, STATUS_TEXT, sectionHelp } from '../components/resume/builder/sectionMeta.js'
import { BUTTON, CHIP, DANGER_BUTTON, FIELD, LABEL, PRIMARY_BUTTON } from '../components/resume/builder/styles.js'
import { essentialsProgress, sectionStatus } from '../components/resume/model/completion.js'
import { pageMetrics } from '../components/resume/model/fit.js'
import { resumeFromProfile } from '../components/resume/model/importProfile.js'
import { CORE_SECTIONS, SECTION_LABELS, hasContent, isCustomKey, sectionLabel } from '../components/resume/model/layout.js'
import { placeholderCount } from '../components/resume/model/lint.js'
import { mapAnalysedResume, migrateV1 } from '../components/resume/model/migrate.js'
import { moveAmong } from '../components/resume/model/paths.js'
import { isResumeEmpty } from '../components/resume/model/schema.js'
import {
    addSection,
    addableSections,
    editorSections,
    elementIdOf,
    removeSection,
    renameSection,
    sectionKeyOf,
} from '../components/resume/model/sections.js'
import { applyTailoring } from '../components/resume/model/tailor.js'
import { useAiAssist } from '../components/resume/useAiAssist'
import { useFitToPage } from '../components/resume/useFitToPage'
import { useMediaQuery } from '../components/resume/useMediaQuery'
import { usePageCount } from '../components/resume/usePageCount'
import { usePaidAction } from '../components/resume/usePaidAction'
import { useProfileImport } from '../components/resume/useProfileImport'
import { useResumeDraft } from '../components/resume/useResumeDraft'
import { useScaledBox } from '../components/resume/useScaledBox'
import { useUndo } from '../components/resume/useUndo'
import { costLabel, usePricing } from '../hooks/usePricing'

const labelFor = (resume, key) => (key === 'contact' ? CONTACT_LABEL : sectionLabel(resume, key))

const ICON = { size: 14, strokeWidth: 1.6, 'aria-hidden': 'true' }

/** The open section's status as a ramp step and the word; it was not shown here before. */
const STATUS_CHIP = {
    complete: 'border-[var(--color-accent-400)] text-[var(--color-accent-800)]',
    partial: 'border-[var(--color-accent-600)] text-[var(--color-accent-900)]',
    empty: 'border-[var(--color-divider)] text-[var(--text-60)]',
}

function SectionForm({ section, ...props }) {
    if (isCustomKey(section)) return <CustomSectionForm sectionKey={section} {...props} />

    switch (section) {
        case 'summary':
            return <SummaryForm {...props} />
        case 'education':
            return <EducationForm {...props} />
        case 'skills':
            return <SkillsForm {...props} />
        case 'experience':
            return <ExperienceForm {...props} />
        case 'projects':
            return <ProjectsForm {...props} />
        case 'certifications':
            return <CertificationsForm {...props} />
        case 'achievements':
            return <AchievementsForm {...props} />
        case 'positions':
            return <PositionsForm {...props} />
        case 'coursework':
            return <CourseworkForm {...props} />
        default:
            return <ContactForm {...props} />
    }
}

/** On screens without the section list: a native select, which every device makes easy to use. */
function SectionPicker({ resume, sections, value, onChange }) {
    const id = useId()

    return (
        <div className='flex flex-col gap-[6px]'>
            <label htmlFor={id} className={LABEL}>Section</label>
            <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={FIELD}>
                {sections.map((key) => (
                    <option key={key} value={key}>
                        {labelFor(resume, key)} ({STATUS_TEXT[sectionStatus(resume, key)]})
                    </option>
                ))}
            </select>
        </div>
    )
}

/** Essentials done, as a 2px accent rule that fills; it was a green bar. */
function EssentialsProgress({ resume }) {
    const { done, total } = essentialsProgress(resume)

    return (
        <div className='pl-[9px]'>
            <p className='m-0 text-[11px] uppercase tracking-[0.08em] text-[var(--text-55)]'>
                Essentials · <span className='tnum'>{done} of {total}</span>
            </p>
            <div className='mt-[6px] h-[2px] overflow-hidden bg-[var(--color-divider)]' role='progressbar' aria-label='Essential sections complete'
                aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                <div className='h-full origin-left bg-[var(--color-accent)] transition-transform duration-200 ease-out' style={{ transform: `scaleX(${done / total})` }} />
            </div>
        </div>
    )
}

function ResumeBuilder({ user, setUser, onSignOut }) {
    const { resume, setResume, activeSection, setActiveSection, clearDraft, unreadable, saved } = useResumeDraft(user?.userId)
    const { resume: analysed } = useSelector((state) => state.resume)
    const pricing = usePricing()
    const undo = useUndo()

    // From tablet width the panes sit side by side and wrap; below it, Edit and Preview tabs.
    const twoPanes = useMediaQuery('(min-width: 768px)')
    const showNav = twoPanes

    const [mobileView, setMobileView] = useState('edit')
    const [arranging, setArranging] = useState(false)
    const [customising, setCustomising] = useState(false)
    const [dialog, setDialog] = useState(null)
    const focusHeading = useRef(false)

    const applyBalance = (interviewCoin) => {
        if (typeof interviewCoin === 'number') setUser((prev) => ({ ...prev, interviewCoin }))
    }

    // Owned here, not by a form or dialog, so a paid result survives moving between sections or closing the dialog.
    const assist = useAiAssist(applyBalance)
    const review = usePaidAction(scoreDraft, applyBalance)
    const tailoring = usePaidAction(tailorDraft, applyBalance)

    const metrics = pageMetrics(resume.settings)
    const { sheetRef, setSheet, height: sheetHeight, pages, offsets } = usePageCount(metrics)
    const { containerRef, scale } = useScaledBox(metrics.pageWidthPx)

    const updateSettings = (fields) => setResume((current) => ({ ...current, settings: { ...current.settings, ...fields } }))

    const fit = useFitToPage({ sheetRef, settings: resume.settings, setDensity: (density) => updateSettings({ density }) })

    const sections = editorSections(resume)
    const section = sections.includes(activeSection) ? activeSection : 'contact'
    const position = sections.indexOf(section)
    const next = sections[position + 1]
    const addOptions = addableSections(resume)
    const removable = section !== 'contact' && !CORE_SECTIONS.includes(section)
    const targetRole = resume.targetRole || analysed?.suggestedRole || ''

    const selectSection = (key) => {
        focusHeading.current = true
        setActiveSection(key)
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    // Moving to another section moves focus to its heading, for keyboard and screen reader users.
    const bindHeading = (node) => {
        if (node && focusHeading.current) {
            focusHeading.current = false
            node.focus({ preventScroll: true })
        }
    }

    /** "Go to" from the review: open the section, then focus the entry or bullet the issue is about. */
    const goToRef = (ref) => {
        const key = sectionKeyOf(ref)

        if (!key || !sections.includes(key)) return

        const elementId = elementIdOf(ref)

        focusHeading.current = !elementId
        setDialog(null)

        flushSync(() => {
            setActiveSection(key)
            setMobileView('edit')
        })

        const target = elementId ? document.getElementById(elementId) : null

        if (target) {
            target.scrollIntoView({ block: 'center', behavior: 'smooth' })
            target.focus({ preventScroll: true })
        } else {
            window.scrollTo({ top: 0, behavior: 'smooth' })
        }
    }

    const moveSection = (key, delta) =>
        setResume((current) => ({
            ...current,
            settings: {
                ...current.settings,
                sectionOrder: moveAmong(current.settings.sectionOrder, key, editorSections(current).slice(1), delta),
            },
        }))

    const toggleHidden = (key) =>
        setResume((current) => {
            const { hidden } = current.settings
            return { ...current, settings: { ...current.settings, hidden: hidden.includes(key) ? hidden.filter((item) => item !== key) : [...hidden, key] } }
        })

    const addNewSection = (kind) => {
        const { resume: added, key } = addSection(resume, kind)

        if (!key) return

        setResume(added)
        selectSection(key)
    }

    const removeCurrentSection = () => {
        const label = labelFor(resume, section)

        if (hasContent(resume, section) && !window.confirm(`Remove ${label} and everything in it? You can undo this straight after.`)) return

        const previous = resume
        const removed = removeSection(resume, section)
        const removedKey = section

        setResume(removed)
        selectSection(sections[position - 1] ?? 'contact')
        undo.push(`${label} removed`, () => {
            setResume((current) => (current === removed ? previous : current))
            setActiveSection(removedKey)
        })
    }

    const renameHeading = (text) => setResume((current) => renameSection(current, section, text))

    /** Swap in imported content, keeping the layout, with undo. */
    const replaceResume = (imported, label) => {
        const previous = resume

        setResume(imported)
        selectSection('contact')
        undo.push(label, () => setResume((current) => (current === imported ? previous : current)))
    }

    const importer = useProfileImport((profile) =>
        replaceResume(resumeFromProfile(profile, { settings: resume.settings, targetRole }), 'Resume imported')
    )

    const importing = importer.status === 'loading'

    const startImport = () => {
        if (!isResumeEmpty(resume) && !window.confirm('Replace your current resume with the details from your uploaded resume? You can undo this straight after.')) return

        undo.dismiss()
        window.scrollTo({ top: 0, behavior: 'smooth' })
        importer.start()
    }

    /** The analysis's lines as they are, for when the structured import fails. */
    const quickImport = () => {
        importer.dismiss()
        replaceResume(resumeFromProfile(migrateV1(mapAnalysedResume(analysed)), { settings: resume.settings, targetRole }), 'Resume imported')
    }

    /** Apply the ticked tailoring suggestions. The suggestions stay, so more can be applied later. */
    const applyTailor = (choice) => {
        const previous = resume
        const tailored = applyTailoring(resume, tailoring.data, choice)

        setDialog(null)

        if (tailored === resume) return

        setResume(tailored)
        undo.push('Tailoring applied', () => setResume((current) => (current === tailored ? previous : current)))
    }

    /** Another resume is open, so what belonged to the last one goes. A duplicate matches its original, so its AI results still apply. */
    const afterSwitch = (kind) => {
        undo.dismiss()

        if (kind === 'duplicate') return

        review.clear()
        if (kind !== 'copy') tailoring.clear()
    }

    /** The ticked suggestions saved as a new resume named after the job; the resume they came from stays as it was. */
    const applyTailorToCopy = async (choice, job) => {
        const base = saved.current?.title ?? 'My resume'
        const role = [job.title.trim(), job.company.trim()].filter(Boolean).join(' at ')
        const result = await saved.saveAsCopy(
            (source) => applyTailoring(source, tailoring.data, choice),
            role ? `${base} – ${role}` : `${base} (tailored)`
        )

        if (result.ok) {
            setDialog(null)
            afterSwitch('copy')
        }

        return result
    }

    const startOver = () => {
        if (!window.confirm('Clear this resume and start again? You can undo this straight after.')) return

        const previous = resume

        clearDraft()
        undo.push('Resume cleared', () => setResume((current) => (isResumeEmpty(current) ? previous : current)))
    }

    const name = resume.contact.name.trim()
    const downloadTitle = name ? `${name} Resume` : 'Resume'
    const draftTitle = saved.current?.title ?? 'My resume'
    const placeholders = placeholderCount(resume)

    const formProps = {
        resume,
        update: setResume,
        undo,
        assist,
        assistCost: pricing['resume-assist']?.coins,
        bulletCost: pricing['resume-bullet']?.coins,
    }

    const status = sectionStatus(resume, section)

    const editor = (
        <div className='flex min-w-0 flex-col gap-[var(--space-5)]'>
            {!showNav && (
                <div className='flex flex-col gap-[var(--space-2)]'>
                    <SectionPicker resume={resume} sections={sections} value={section} onChange={selectSection} />
                    <AddSectionMenu options={addOptions} onAdd={addNewSection} />
                </div>
            )}

            {/* Keyed by section, so moving to another section resets the rename form and refocuses the heading. */}
            <div key={`heading:${section}`} className='flex flex-wrap items-start justify-between gap-[var(--space-3)] border-b border-[var(--color-divider)] pb-[var(--space-3)]'>
                <div className='min-w-0'>
                    <p className='m-0 mb-[4px] text-[11px] uppercase tracking-[0.08em] text-[var(--text-55)]'>Section {position + 1} of {sections.length}</p>
                    <SectionHeading
                        label={labelFor(resume, section)}
                        standardLabel={SECTION_LABELS[section]}
                        headingRef={bindHeading}
                        onRename={section === 'contact' || isCustomKey(section) ? undefined : renameHeading}
                    />
                    <p className='m-0 mt-[4px] max-w-[56ch] text-[13px] leading-[1.7] text-[var(--text-65)]'>{sectionHelp(section)}</p>
                </div>
                <span className={`${CHIP} ${STATUS_CHIP[status]}`}>{STATUS_TEXT[status]}</span>
            </div>

            <SectionForm key={`form:${section}`} section={section} {...formProps} />

            {removable && (
                <div>
                    <button type='button' onClick={removeCurrentSection} className={DANGER_BUTTON}>
                        <Trash2 {...ICON} /> Remove section
                    </button>
                </div>
            )}

            <div className='flex flex-wrap items-center justify-between gap-[var(--space-2)] border-t border-[var(--color-divider)] pt-[var(--space-4)]'>
                <button type='button' onClick={() => selectSection(sections[position - 1])} disabled={position === 0} className={BUTTON}>
                    <ArrowLeft {...ICON} /> Previous
                </button>
                {next ? (
                    <button type='button' onClick={() => selectSection(next)} className={`${PRIMARY_BUTTON} max-w-full`}>
                        <span className='truncate'>Next: {labelFor(resume, next)}</span> <ArrowRight {...ICON} />
                    </button>
                ) : !twoPanes ? (
                    <button type='button' onClick={() => setMobileView('preview')} className={PRIMARY_BUTTON}>
                        <Eye {...ICON} /> Preview and download
                    </button>
                ) : null}
            </div>
        </div>
    )

    const preview = (
        <PreviewPane
            resume={resume}
            metrics={metrics}
            sheetRef={sheetRef}
            onSheet={setSheet}
            sheetHeight={sheetHeight}
            pages={pages}
            offsets={offsets}
            containerRef={containerRef}
            scale={scale}
            customising={customising}
            onToggleCustomise={() => setCustomising((open) => !open)}
            onChangeSettings={updateSettings}
            fit={fit}
            showFit={!showNav}
            downloadTitle={downloadTitle}
            placeholders={placeholders}
            onGoTo={goToRef}
        />
    )

    const reviewScore = review.data?.score

    return (
        <AppShell user={user} onSignOut={onSignOut ?? (() => setUser(null))}>
            {/* Positioned, so the resume switcher's panel lines up under the whole row. */}
            <header className='relative flex flex-wrap items-center gap-x-[var(--space-4)] gap-y-[var(--space-2)] border-b border-[var(--color-divider)] px-[var(--space-3)] py-[var(--space-3)] md:px-[var(--space-6)]'>
                <div className='min-w-0'>
                    <p className='m-0 mb-[2px] text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>Resume builder</p>
                    <div className='flex min-w-0 items-center gap-[var(--space-2)]'>
                        {/* Not a heading: the open section is the page's h1, which moving between sections focuses. */}
                        <p className='m-0 min-w-0 truncate font-display text-[20px] font-semibold leading-[1.2]' title={draftTitle}>{draftTitle}</p>
                        {saved.ready && <ResumeSwitcher saved={saved} onSwitch={afterSwitch} disabled={importing} />}
                    </div>
                </div>

                <span className='flex-1' />

                <span className='inline-flex items-center gap-[6px] text-[12px] text-[var(--text-55)]' aria-live='polite'>
                    {saved.status === 'saved' && <Check size={13} strokeWidth={1.8} className='text-[var(--color-accent-700)]' aria-hidden='true' />}
                    {SAVE_STATUS_TEXT[saved.status]}
                </span>

                <div className='flex flex-wrap items-start gap-[var(--space-2)]'>
                    {analysed && (
                        <button type='button' onClick={startImport} disabled={importing} className={BUTTON}
                            title='Fill the builder from your uploaded resume'>
                            <Upload {...ICON} />
                            {importing ? 'Importing…' : 'Import resume'}
                        </button>
                    )}
                    {!isResumeEmpty(resume) && (
                        <button type='button' onClick={startOver} disabled={importing} className={BUTTON} aria-label='Start over' title='Start over'>
                            <RotateCcw {...ICON} />
                        </button>
                    )}
                    <button type='button' onClick={() => setDialog('review')} className={BUTTON}>
                        {Number.isFinite(reviewScore) ? `Review · ${reviewScore}/100` : `Review${costLabel(pricing['resume-draft-score']?.coins)}`}
                    </button>
                    <button type='button' onClick={() => setDialog('tailor')} className={BUTTON}>
                        Tailor to a job{costLabel(pricing['resume-tailor']?.coins)}
                    </button>
                    <DownloadBtn docRef={sheetRef} documentTitle={downloadTitle} settings={resume.settings} placeholders={placeholders} formats={['pdf']} />
                </div>

                {!twoPanes && (
                    <div role='tablist' aria-label='Builder view' className='flex basis-full overflow-hidden rounded-[4px] border border-[var(--color-divider)]'>
                        {[['edit', 'Edit', Pencil], ['preview', 'Preview', Eye]].map(([view, label, Icon], index) => (
                            <button key={view} type='button' role='tab' aria-selected={mobileView === view} onClick={() => setMobileView(view)}
                                className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-[6px] font-display text-[13px] font-semibold ${
                                    index > 0 ? 'border-l border-[var(--color-divider)]' : ''
                                } ${
                                    mobileView === view
                                        ? 'text-[var(--color-accent-700)] shadow-[inset_0_0_0_1px_var(--color-accent)]'
                                        : 'hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)]'
                                }`}>
                                <Icon {...ICON} /> {label}
                            </button>
                        ))}
                    </div>
                )}
            </header>

            <ImportBanner
                status={importer.status}
                message={importer.message}
                code={importer.code}
                onCancel={importer.cancel}
                onRetry={importer.start}
                onQuickImport={analysed ? quickImport : undefined}
                onDismiss={importer.dismiss}
            />

            <SyncBanner key={saved.status} saved={saved} />

            {unreadable && (
                <div className='px-[var(--space-3)] md:px-[var(--space-6)]'>
                    <p role='alert' className={`${NOTICE} m-0 mt-[var(--space-3)]`}>
                        This browser has a newer copy of your resume that this page can&apos;t read, so changes here won&apos;t be saved. Reload the page to use the latest version.
                    </p>
                </div>
            )}

            {/*
              Three panes that reflow rather than overlap: under about 1000px the
              preview wraps beneath, full width. On a phone the Edit and Preview
              tabs choose one; the preview stays mounted when hidden, because the
              header's Download PDF prints its sheet.

              Paused while an import runs: the import replaces whatever is typed meanwhile.
            */}
            <div inert={importing} className={`flex flex-wrap items-stretch transition-opacity ${importing ? 'opacity-50' : ''}`}>
                {showNav && (
                    <div className='min-w-[180px] flex-[0_1_200px] border-r border-[var(--color-divider)] px-[var(--space-3)] py-[var(--space-5)]'>
                        <div className='sticky top-[var(--space-5)] flex flex-col gap-[var(--space-5)]'>
                            <EssentialsProgress resume={resume} />
                            <SectionNav
                                resume={resume}
                                sections={sections}
                                active={section}
                                onSelect={selectSection}
                                arranging={arranging}
                                onToggleArranging={() => setArranging((open) => !open)}
                                onMove={moveSection}
                                onToggleHidden={toggleHidden}
                                addOptions={addOptions}
                                onAdd={addNewSection}
                            />
                            <div className='border-t border-[var(--color-divider)] pt-[var(--space-3)]'>
                                <FitReadout sheetHeight={sheetHeight} pages={pages} metrics={metrics} fit={fit} />
                            </div>
                        </div>
                    </div>
                )}

                <div hidden={!twoPanes && mobileView !== 'edit'} className='min-w-0 flex-[1_1_400px] px-[var(--space-3)] py-[var(--space-5)] md:p-[var(--space-6)]'>
                    {editor}
                </div>

                <aside hidden={!twoPanes && mobileView !== 'preview'} aria-label='Preview and checks'
                    className='min-w-0 flex-[1_1_340px] border-l border-[var(--color-divider)] bg-[color-mix(in_srgb,var(--color-surface)_35%,transparent)] px-[var(--space-3)] py-[var(--space-5)] md:p-[var(--space-5)]'>
                    {/* Held in view beside a long section once the three panes sit side by side. */}
                    <div className='lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto'>{preview}</div>
                </aside>
            </div>

            {/* Outside the panes, which go inert during an import. */}
            <Dialog open={dialog === 'review'} onClose={() => setDialog(null)} title='Resume review'
                description='A score out of 100, and what to fix first.'>
                <ScorePanel resume={resume} review={review} cost={pricing['resume-draft-score']?.coins} onGoTo={goToRef} />
            </Dialog>

            <Dialog open={dialog === 'tailor'} onClose={() => setDialog(null)} title='Tailor to a job'
                description='Suggestions built from what your resume already says, for you to review.'>
                <TailorDialog resume={resume} tailoring={tailoring} cost={pricing['resume-tailor']?.coins} onApply={applyTailor}
                    onApplyToCopy={saved.ready ? applyTailorToCopy : undefined} />
            </Dialog>

            <UndoToast action={undo.action} onUndo={undo.undoLast} onDismiss={undo.dismiss} />
        </AppShell>
    )
}

export default ResumeBuilder
