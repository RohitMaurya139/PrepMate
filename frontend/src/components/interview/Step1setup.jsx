import { motion } from "motion/react"
import { FiArrowLeft, FiArrowRight, FiBriefcase, FiCheck, FiCheckCircle, FiFileText, FiHome, FiUploadCloud } from 'react-icons/fi'
import { Link, useNavigate } from 'react-router-dom'
import { useId, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { uploadResume as uploadResumeApi } from '../../apis/resume.api'
import { startInterview } from '../../apis/interview.api'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import { setResume } from '../../redux/resumeSlice'

const TYPES = [
    { value: "technical", label: "Technical" },
    { value: "hr", label: "HR" },
]

const DIFFICULTIES = [
    { value: "mixed", label: "Mixed" },
    { value: "easy", label: "Easy" },
    { value: "medium", label: "Medium" },
    { value: "hard", label: "Hard" },
]

const QUESTION_COUNTS = [3, 6, 10].map((count) => ({ value: count, label: String(count) }))

/** A single-choice group of buttons, exposed to assistive technology as radios. */
function Segmented({ label, options, value, onChange }) {
    const labelId = useId()

    return (
        <div role="radiogroup" aria-labelledby={labelId}>
            <span id={labelId} className='text-xs font-medium text-zinc-400'>{label}</span>
            <div className='mt-1.5 flex rounded-xl bg-[#17181E] p-1 border border-white/10'>
                {options.map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={value === option.value}
                        onClick={() => onChange(option.value)}
                        className={`flex-1 h-9 rounded-lg text-xs sm:text-sm font-medium transition-all ${value === option.value ? "bg-white text-black" : "text-zinc-400 hover:text-white"}`}>
                        {option.label}
                    </button>
                ))}
            </div>
        </div>
    )
}

function Step1setup({ user, setUser }) {
    const navigate = useNavigate()
    const dispatch = useDispatch()
    const pricing = usePricing()
    const roleId = useId()
    const companyId = useId()

    const { resume } = useSelector((state) => state.resume)
    const [role, setRole] = useState("");
    const [type, setType] = useState("technical");
    const [difficulty, setDifficulty] = useState("mixed")
    const [questionCount, setQuestionCount] = useState(6)
    const [company, setCompany] = useState("")
    const [useResume, setUseResume] = useState(!!resume)
    const [file, setFile] = useState(null)
    const [uploading, setUploading] = useState(false)
    const [starting, setStarting] = useState(false)
    const [error, setError] = useState(null)

    const applyBalance = (interviewCoin) => {
        if (typeof interviewCoin === "number") setUser((prev) => ({ ...prev, interviewCoin }))
    }

    const showError = (failure, fallback) =>
        setError({ message: errorMessage(failure, fallback), needsCoins: isInsufficientCoins(failure) })

    /**
     * Coins are charged by the server that does the work, and refunded there
     * if it fails. The browser used to charge itself first, with an amount it
     * chose, which meant the AI endpoints were free to anyone calling them directly.
     */
    const uploadResume = async () => {
        if (!file) {
            setError({ message: "Please choose a PDF first." })
            return
        }

        setError(null)
        setUploading(true)

        try {
            const result = await uploadResumeApi(file)
            dispatch(setResume(result?.data ?? null))
            applyBalance(result?.interviewCoin)
            setFile(null)
        } catch (uploadError) {
            showError(uploadError, "Upload failed. Please try again.")
        } finally {
            setUploading(false)
        }
    }

    const start = async () => {
        if (!role.trim() || starting) return

        setError(null)
        setStarting(true)

        try {
            const response = await startInterview({ role, type, useResume, resume, difficulty, questionCount, company })

            applyBalance(response?.interviewCoin)

            if (!response?.interviewId) {
                throw new Error("The interview could not be created. Please try again.")
            }

            navigate(`/interview/${response.interviewId}`)
        } catch (startError) {
            showError(startError, "Could not start the interview.")
            setStarting(false)
        }
    }

    const interviewCost = pricing["interview-start"]?.coinsByQuestions?.[questionCount]
    const uploadCost = pricing["resume-analysis"]?.coins

    return (
        <div className='min-h-screen bg-white flex items-center justify-center p-3 sm:p-5'>
            <motion.div
                initial={{ opacity: 0, y: 25 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
                className='w-full max-w-4xl bg-[#0E1016] border border-white/10 rounded-2xl sm:rounded-[24px] overflow-hidden grid lg:grid-cols-[40%_60%] shadow-[0_0_60px_rgba(255,255,255,.03)]'>

                {/* left */}

                <div className='p-5 sm:p-7 border-b lg:border-b-0 lg:border-r border-white/5 flex flex-col justify-start gap-4'>

                    <div>
                        <button
                            type="button"
                            onClick={() => navigate("/dashboard")}
                            className='inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-white'>
                            <FiArrowLeft size={12} aria-hidden="true" />
                            <span className='text-xs text-zinc-300'>Back</span>
                        </button>
                        <h2 className='mt-4 text-xl sm:text-2xl font-bold text-white leading-snug'>
                            Welcome back,<br />
                            {user?.name}
                        </h2>

                        <p className='mt-2 text-xs sm:text-sm leading-6 text-zinc-400'>
                            Practice realistic AI interviews, receive instant feedback,
                            and improve before your next job interview.
                        </p>
                    </div>

                    <ul className='space-y-2 sm:space-y-3'>
                        {[
                            "Personalized AI Questions",
                            "Resume Based Interview",
                            "Model Answers In Your Report",
                            "Real Interview Experience",
                        ].map((item) => (
                            <motion.li key={item} whileHover={{ x: 4 }} className='flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3'>
                                <div className='w-7 h-7 shrink-0 rounded-lg bg-white flex items-center justify-center'><FiCheck className='text-black' size={13} aria-hidden="true" /></div>
                                <span className='text-xs sm:text-sm text-zinc-300'>{item}</span>
                            </motion.li>
                        ))}
                    </ul>

                </div>

                {/* right */}
                <div className='p-5 sm:p-7 flex flex-col'>
                    <div>
                        <h2 className='text-lg sm:text-xl font-semibold text-white'>
                            Start Interview
                        </h2>
                        <p className='mt-1 text-xs text-zinc-500'>
                            Configure your interview preferences.
                        </p>
                    </div>

                    <div className='mt-5 flex-1 space-y-4 overflow-y-auto'>

                        <div>
                            <label htmlFor={roleId} className='text-xs font-medium text-zinc-400'>Target Role</label>
                            <div className='mt-1.5 relative'>
                                <FiBriefcase className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={14} aria-hidden="true" />
                                <input
                                    id={roleId}
                                    type="text"
                                    onChange={(e) => setRole(e.target.value)}
                                    value={role}
                                    maxLength={120}
                                    placeholder='Backend Developer'
                                    className='w-full h-11 rounded-xl bg-[#17181E] border border-white/10 pl-10 pr-4 text-sm text-white outline-none focus:border-white/30 transition' />
                            </div>
                        </div>

                        <Segmented label="Interview Type" options={TYPES} value={type} onChange={setType} />

                        <div className='grid gap-4 sm:grid-cols-2'>
                            <Segmented label="Difficulty" options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} />
                            <Segmented label="Questions" options={QUESTION_COUNTS} value={questionCount} onChange={setQuestionCount} />
                        </div>

                        <div>
                            <label htmlFor={companyId} className='text-xs font-medium text-zinc-400'>
                                Target Company <span className='text-zinc-600'>(optional)</span>
                            </label>
                            <div className='mt-1.5 relative'>
                                <FiHome className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={14} aria-hidden="true" />
                                <input
                                    id={companyId}
                                    type="text"
                                    onChange={(e) => setCompany(e.target.value)}
                                    value={company}
                                    maxLength={60}
                                    placeholder='Infosys, Zoho, Amazon...'
                                    className='w-full h-11 rounded-xl bg-[#17181E] border border-white/10 pl-10 pr-4 text-sm text-white outline-none focus:border-white/30 transition' />
                            </div>
                        </div>

                        <div className='rounded-xl border border-white/10 bg-[#17181E] p-4'>
                            <div className='flex items-center justify-between gap-3'>
                                <div>
                                    <h3 className='text-sm font-medium text-white'>Use Resume</h3>
                                    <p className='mt-0.5 text-xs text-zinc-500'>
                                        AI will personalize questions using your resume.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={useResume}
                                    aria-label="Use my resume to personalise questions"
                                    onClick={() => setUseResume(!useResume)}
                                    className={`relative shrink-0 w-12 h-7 rounded-full transition ${useResume ? "bg-white" : "bg-zinc-700"}`}>
                                    <span className={`absolute top-0.5 w-6 h-6 rounded-full bg-black transition-all ${useResume ? "left-5.5" : "left-0.5"}`} />
                                </button>
                            </div>
                        </div>

                        {resume && useResume && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className='rounded-xl border border-green-500/20 bg-green-500/5 p-4'>
                                <div className='flex items-center gap-3'>
                                    <div className='w-9 h-9 shrink-0 rounded-lg bg-green-500 flex items-center justify-center'>
                                        <FiFileText size={15} className='text-white' aria-hidden="true" />
                                    </div>
                                    <div className='flex-1 min-w-0'>
                                        <h4 className='text-sm font-semibold text-white'>Resume Ready <span className='text-gray-400'>({resume?.label || resume?.suggestedRole})</span></h4>
                                        <p className='text-xs text-zinc-400'>
                                            Resume detected successfully.
                                        </p>
                                    </div>
                                    <FiCheckCircle size={18} className='text-green-400 shrink-0' aria-hidden="true" />
                                </div>
                            </motion.div>
                        )}

                        {useResume && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className='rounded-xl border-2 border-dashed border-white/10 bg-[#17181E] p-4'>

                                <label className='cursor-pointer flex flex-col items-center'>
                                    <div className='w-11 h-11 rounded-xl bg-white flex items-center justify-center'><FiUploadCloud size={20} className='text-black' aria-hidden="true" /></div>
                                    <span className='mt-3 text-sm font-semibold text-white'>Upload Resume</span>
                                    <span className='mt-1 text-xs text-zinc-500 text-center'>
                                        {resume
                                            ? "Uploading a resume adds it to your library and uses it for interviews from now on."
                                            : "Upload your resume to generate personalized interview questions."
                                        }
                                    </span>
                                    <input type="file" className='sr-only' accept='.pdf,application/pdf'
                                        onChange={(e) => { if (e.target.files[0]) setFile(e.target.files[0]) }} />
                                </label>

                                {file && (
                                    <div className='mt-4'>
                                        <div className='rounded-lg bg-black/20 border border-white/10 p-2.5'>
                                            <p className='text-xs text-zinc-300 truncate'>{file.name}</p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={uploadResume}
                                            disabled={uploading}
                                            className='mt-3 w-full h-10 rounded-xl bg-white text-black text-sm font-semibold hover:opacity-90 transition disabled:opacity-60'>
                                            {uploading ? "Analyzing..." : `Upload${costLabel(uploadCost)}`}
                                        </button>
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </div>

                    {error && (
                        <p role="alert" className='mt-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300'>
                            {error.message}
                            {error.needsCoins && (
                                <> <Link to="/billing" className='font-semibold text-white underline underline-offset-2'>Buy coins</Link></>
                            )}
                        </p>
                    )}

                    <motion.button
                        type="button"
                        onClick={start}
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.98 }}
                        disabled={!role.trim() || starting || uploading || (useResume && !resume)}
                        className='mt-5 h-12 rounded-xl bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40 transition'>
                        {starting ? "Starting Interview..." : (
                            <>Start Interview{costLabel(interviewCost)} <FiArrowRight size={15} aria-hidden="true" /></>
                        )}
                    </motion.button>

                </div>

            </motion.div>

        </div>
    )
}

export default Step1setup
