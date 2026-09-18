import { useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { useReactToPrint } from 'react-to-print'
import { downloadResumePdf } from '../../apis/pdf.api'
import fontsCss from './templates/fonts.css?inline'
import resumeCss from './templates/resume.css?inline'
import { fontFacesFor, printPageCss, resolveSettings, sheetVars } from './model/print.js'
import { BUTTON, PRIMARY_BUTTON } from './builder/styles.js'

/** "Priya Sharma Resume" -> "Priya-Sharma-Resume.pdf" */
const fileNameFor = (title, extension) =>
    `${title.normalize('NFKD').replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-') || 'Resume'}.${extension}`

const saveBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = fileName
    document.body.append(link)
    link.click()
    link.remove()

    setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Download the resume as a PDF or a Word document. Both are free.
 *
 * The PDF is printed on the server from the sheet as rendered here, so it
 * matches the preview and needs no print dialog. If that fails (offline, busy,
 * or the service can't print), the browser's print dialog opens instead: only
 * the sheet is printed, with the resume stylesheet and fonts and none of the
 * app's styles, and the page margin stays 0 so no URL header or footer appears.
 *
 * `placeholders` counts [X] markers left by an AI rewrite; downloading with
 * any left asks first, so one never ends up in a sent resume by accident.
 *
 * `formats` picks the buttons shown, so the builder can put the PDF in its
 * header and Word beside the preview; each keeps its own busy state and notice.
 */
function DownloadBtn({ docRef, documentTitle = 'Resume', settings, placeholders = 0, resume, formats = ['word', 'pdf'] }) {
    const [busy, setBusy] = useState(null)
    const [notice, setNotice] = useState('')

    const handlePrint = useReactToPrint({
        contentRef: docRef,
        ignoreGlobalStyles: true,
        pageStyle: [printPageCss(settings), fontsCss, resumeCss].join('\n'),
        onPrintError: () => setBusy(null),
        // react-to-print neither waits for web fonts nor applies documentTitle
        // when printing is customised, so this does both.
        print: async (iframe) => {
            const printDocument = iframe.contentDocument

            try {
                await Promise.all(fontFacesFor(settings).map((face) => printDocument.fonts.load(face)))
                await printDocument.fonts.ready
            } catch {
                // Printing with fallback fonts beats not printing at all.
            }

            const previousTitle = document.title
            document.title = documentTitle
            printDocument.title = documentTitle

            iframe.contentWindow.print()

            document.title = previousTitle
            setBusy(null)
        },
    })

    const confirmPlaceholders = () =>
        placeholders <= 0 ||
        window.confirm(
            `Your resume still has ${placeholders} [X] ${placeholders === 1 ? 'placeholder' : 'placeholders'} where a real number belongs. Download anyway?`
        )

    const downloadPdf = async () => {
        const sheet = docRef.current

        if (!sheet || !confirmPlaceholders()) return

        const { fontKey, paper } = resolveSettings(settings)

        setBusy('pdf')
        setNotice('')

        try {
            const blob = await downloadResumePdf({
                html: sheet.outerHTML,
                css: resumeCss,
                vars: sheetVars(settings),
                fonts: [fontKey],
                paper: paper.id,
                title: documentTitle,
            })

            saveBlob(blob, fileNameFor(documentTitle, 'pdf'))
            setBusy(null)
        } catch {
            setNotice('The PDF couldn’t be made just now, so your browser’s print dialog opened instead. Choose “Save as PDF” there.')
            setBusy('print')
            handlePrint()
        }
    }

    const downloadWord = async () => {
        if (!resume || !confirmPlaceholders()) return

        setBusy('docx')
        setNotice('')

        try {
            const { buildDocx, docxFileName } = await import('./export/buildDocx.js')

            saveBlob(await buildDocx(resume), docxFileName(resume))
        } catch {
            setNotice('The Word document couldn’t be made. Please try again.')
        } finally {
            setBusy(null)
        }
    }

    return (
        <div className='flex flex-col items-end'>
            <div className='flex flex-wrap items-center justify-end gap-[var(--space-2)]'>
                {resume && formats.includes('word') && (
                    <button type='button' onClick={downloadWord} disabled={Boolean(busy)} className={BUTTON}
                        aria-label='Download as a Word document'>
                        <FileText size={14} strokeWidth={1.6} aria-hidden='true' />
                        {busy === 'docx' ? 'Preparing…' : 'Download Word'}
                    </button>
                )}
                {formats.includes('pdf') && (
                    <button type='button' onClick={downloadPdf} disabled={Boolean(busy)} className={PRIMARY_BUTTON}>
                        <Download size={14} strokeWidth={1.6} aria-hidden='true' />
                        {busy === 'pdf' || busy === 'print' ? 'Preparing…' : 'Download PDF'}
                    </button>
                )}
            </div>
            {/* Empty, and so no height, until something goes wrong: it stays mounted so the notice is announced. */}
            <p role='status' className='m-0 mt-[6px] max-w-xs text-right text-[12px] leading-[1.6] text-[var(--color-accent-800)] empty:mt-0'>{notice}</p>
        </div>
    )
}

export default DownloadBtn
