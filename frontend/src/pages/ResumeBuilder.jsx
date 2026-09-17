import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { FiArrowLeft, FiArrowRight, FiDownloadCloud, FiEdit3, FiEye, FiRotateCcw, FiTrash2 } from 'react-icons/fi'
import '../components/resume/templates/fonts.css'
import '../components/resume/templates/resume.css'
import { scoreDraft, tailorDraft } from '../apis/builder.api'
import AddSectionMenu from '../components/resume/builder/AddSectionMenu'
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
import { BUTTON, FIELD, LABEL, PRIMARY_BUTTON } from '../components/resume/builder/styles.js'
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
import { usePricing } from '../hooks/usePricing'

const labelFor = (resume, key) => (key === 'contact' ? CONTACT_LABEL : sectionLabel(resume, key))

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
        <div className='flex flex-col gap-1.5'>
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

function EssentialsProgress({ resume }) {
    const { done, total } = essentialsProgress(resume)

    return (
        <div className='rounded-xl border border-black/8 bg-[#FAFAFA] p-3'>
            <p className='text-xs font-semibold text-black/70'>Essentials: {done} of {total} complete</p>
            <div className='mt-2 h-1.5 overflow-hidden rounded-full bg-black/10' role='progressbar' aria-label='Essential sections complete'
                aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                <div className='h-full rounded-full bg-emerald-600 transition-[width] duration-300' style={{ width: `${(done / total) * 100}%` }} />
            </div>
        </div>
    )
}

function ResumeBuilder({ user, setUser }) {
    const { resume, setResume, activeSection, setActiveSection, clearDraft, unreadable, saved } = useResumeDraft(user?.userId)
    const { resume: analysed } = useSelector((state) => state.resume)
    const pricing = usePricing()
    const navigate = useNavigate()
    const undo = useUndo()

    const twoPanes = useMediaQuery('(min-width: 1024px)')
    const showNav = useMediaQuery('(min-width: 1280px)')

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

    const formProps = {
        resume,
        update: setResume,
        undo,
        assist,
        assistCost: pricing['resume-assist']?.coins,
        bulletCost: pricing['resume-bullet']?.coins,
    }

    const editor = (
        <div className='flex min-w-0 flex-col gap-5'>
            {!showNav && (
                <div className='flex flex-col gap-2'>
                    <SectionPicker resume={resume} sections={sections} value={section} onChange={selectSection} />
                    <AddSectionMenu options={addOptions} onAdd={addNewSection} />
                </div>
            )}

            {/* Keyed by section, so moving to another section resets the rename form and refocuses the heading. */}
            <div key={`heading:${section}`}>
                <p className='text-[11px] font-semibold uppercase tracking-wider text-black/40'>Section {position + 1} of {sections.length}</p>
                <SectionHeading
                    label={labelFor(resume, section)}
                    standardLabel={SECTION_LABELS[section]}
                    headingRef={bindHeading}
                    onRename={section === 'contact' || isCustomKey(section) ? undefined : renameHeading}
                />
                <p className='mt-1 text-sm leading-6 text-black/55'>{sectionHelp(section)}</p>
            </div>

            <SectionForm key={`form:${section}`} section={section} {...formProps} />

            {removable && (
                <div>
                    <button type='button' onClick={removeCurrentSection} className={`${BUTTON} hover:border-red-300 hover:text-red-700`}>
                        <FiTrash2 aria-hidden='true' /> Remove section
                    </button>
                </div>
            )}

            <div className='flex items-center justify-between gap-2 border-t border-black/8 pt-4'>
                <button type='button' onClick={() => selectSection(sections[position - 1])} disabled={position === 0} className={BUTTON}>
                    <FiArrowLeft aria-hidden='true' /> Previous
                </button>
                {next ? (
                    <button type='button' onClick={() => selectSection(next)} className={PRIMARY_BUTTON}>
                        Next: {labelFor(resume, next)} <FiArrowRight aria-hidden='true' />
                    </button>
                ) : !twoPanes ? (
                    <button type='button' onClick={() => setMobileView('preview')} className={PRIMARY_BUTTON}>
                        <FiEye aria-hidden='true' /> Preview and download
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
            downloadTitle={name ? `${name} Resume` : 'Resume'}
            placeholders={placeholderCount(resume)}
            onReview={() => setDialog('review')}
            onTailor={() => setDialog('tailor')}
            reviewCost={pricing['resume-draft-score']?.coins}
            tailorCost={pricing['resume-tailor']?.coins}
            reviewScore={review.data?.score}
        />
    )

    return (
        <div className='min-h-dvh bg-white text-[#0A0A0A]'>
            <header className='sticky top-0 z-30 border-b border-black/8 bg-white/90 backdrop-blur-xl'>
                {/* Positioned, so the resume switcher's panel lines up under the whole row. */}
                <div className='relative mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5'>
                    <div className='flex min-w-0 items-center gap-2'>
                        <button type='button' onClick={() => navigate('/dashboard')} className='flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25'>
                            <span className='text-base font-extrabold'>FresherAI</span>
                            <span className='hidden rounded bg-black/5 px-1.5 py-0.5 text-[11px] text-black/55 lg:block'>Resume Builder</span>
                        </button>
                        {saved.ready && <ResumeSwitcher saved={saved} onSwitch={afterSwitch} disabled={importing} />}
                    </div>

                    <div className='flex shrink-0 items-center gap-1.5'>
                        <span className='hidden text-xs text-black/45 md:block' aria-live='polite'>{SAVE_STATUS_TEXT[saved.status]}</span>
                        {analysed && (
                            <button type='button' onClick={startImport} disabled={importing} className={BUTTON}
                                title='Fill the builder from your uploaded resume'>
                                <FiDownloadCloud aria-hidden='true' />
                                <span className='hidden sm:inline'>{importing ? 'Importing…' : 'Import resume'}</span>
                                <span className='sr-only sm:hidden'>Import uploaded resume</span>
                            </button>
                        )}
                        {!isResumeEmpty(resume) && (
                            <button type='button' onClick={startOver} disabled={importing} className={BUTTON} aria-label='Start over' title='Start over'>
                                <FiRotateCcw aria-hidden='true' />
                            </button>
                        )}
                    </div>
                </div>

                {!twoPanes && (
                    <div role='tablist' aria-label='Builder view' className='mx-auto flex max-w-[1440px] gap-1 px-3 pb-2'>
                        {[['edit', 'Edit', FiEdit3], ['preview', 'Preview', FiEye]].map(([view, label, Icon]) => (
                            <button key={view} type='button' role='tab' aria-selected={mobileView === view} onClick={() => setMobileView(view)}
                                className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition ${mobileView === view ? 'bg-black text-white' : 'bg-black/5 text-black/60'}`}>
                                <Icon aria-hidden='true' /> {label}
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
                <p role='alert' className='mx-auto mt-3 max-w-[1440px] rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900'>
                    This browser has a newer copy of your resume that this page can&apos;t read, so changes here won&apos;t be saved. Reload the page to use the latest version.
                </p>
            )}

            {/* Paused while an import runs: the import replaces whatever is typed meanwhile. */}
            <main inert={importing} className={`mx-auto max-w-[1440px] px-3 py-5 transition-opacity sm:px-5 lg:py-8 ${importing ? 'opacity-50' : ''}`}>
                {twoPanes ? (
                    <div className={`grid items-start gap-6 xl:gap-8 ${showNav ? 'grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'}`}>
                        {showNav && (
                            <aside className='sticky top-20 flex flex-col gap-4'>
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
                            </aside>
                        )}
                        <div className='min-w-0'>{editor}</div>
                        <div className='sticky top-20 max-h-[calc(100dvh-6rem)] min-w-0 overflow-y-auto rounded-2xl bg-[#F4F4F5] p-4'>{preview}</div>
                    </div>
                ) : mobileView === 'edit' ? (
                    editor
                ) : (
                    <div className='rounded-2xl bg-[#F4F4F5] p-3'>{preview}</div>
                )}
            </main>

            {/* Outside <main>, which goes inert during an import. */}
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
        </div>
    )
}

export default ResumeBuilder
