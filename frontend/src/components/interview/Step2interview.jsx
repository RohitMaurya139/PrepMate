import { useEffect, useRef } from 'react'
import { useState } from 'react'
import maleVideo from "../../assets/male-ai.mp4"
import femaleVideo from "../../assets/female-ai.mp4"
import { AnimatePresence, motion } from "motion/react"
import { ArrowRight, Code, Mic, MicOff, Video, VideoOff } from 'lucide-react'
import CodeEditor from './CodeEditor'
import Timer from './Timer'
import { getInterview, submitAnswer } from '../../apis/interview.api'
import { errorMessage, hasErrorCode, isRateLimited } from '../../utils/axios'
import { useNavigate } from 'react-router-dom'

/**
 * How often, and for how long, to wait on a turn the server already has or is
 * still scoring. The answer lock (150 s) outlasts the gateway timeout (120 s).
 */
const RECOVERY_POLL_MS = 5000
const RECOVERY_TIMEOUT_MS = 160_000

function Step2interview({ interviewData, user }) {
  const navigate = useNavigate()

  // -- State --
  const [question, setQuestion] = useState(interviewData.question);
  const [currentIndex, setCurrentIndex] = useState(interviewData.currentQuestion || 0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // The last submit was turned away by the rate limit: shown as its own notice, with a retry.
  const [markerBusy, setMarkerBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [timeLeft, setTimeLeft] = useState(interviewData.question.timer || 60);
  const [timerActive, setTimerActive] = useState(true);

  // UI toggles
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);

  // Speech
  const [isAIPlaying, setIsAIPlaying] = useState(false);
  const [subtitle, setSubtitle] = useState("");
  const [selectedVoice, setSelectedVoice] = useState(null);
  const [voiceGender, setVoiceGender] = useState("female");
  const [introSpoken, setIntroSpoken] = useState(false);

  // Refs
  const aiVideoRef = useRef(null);
  const userVideoRef = useRef(null);
  const recognitionRef = useRef(null);
  const streamRef = useRef(null);

  /**
   * Speech and timer callbacks outlive the render that created them, so they
   * read current values through refs. Reading captured state instead left the
   * mic stuck off and could re-submit a stale answer.
   */
  const micOnRef = useRef(micOn);
  const voiceRef = useRef(null);
  const answerRef = useRef("");
  const listeningRef = useRef(false);
  const submittingRef = useRef(false);
  const unmountedRef = useRef(false);
  const spokenQuestionRef = useRef(null);
  const currentIndexRef = useRef(currentIndex);

  useEffect(() => { micOnRef.current = micOn; }, [micOn]);
  useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);
  useEffect(() => { answerRef.current = answer; }, [answer]);
  useEffect(() => { voiceRef.current = selectedVoice; }, [selectedVoice]);

  const videoSource = voiceGender === "female" ? femaleVideo : maleVideo
  const showMicon = micOn && !isAIPlaying

  // The count is the progress now, so the separate progress bar is gone.
  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0
  const initials = user?.name
    ? user.name.split(" ").map((part) => part[0]).join("").toUpperCase().slice(0, 2)
    : "U"

  // -- Speech recognition --

  const startMic = () => {
    listeningRef.current = true;
    try { recognitionRef.current?.start() } catch { /* already running */ }
  };

  const stopMic = () => {
    listeningRef.current = false;
    try { recognitionRef.current?.stop() } catch { /* already stopped */ }
  };

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const rec = new SpeechRecognition();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = false;

    rec.onresult = (event) => {
      const transcript = event.results[event.results.length - 1][0].transcript;
      setAnswer((prev) => (prev ? prev + " " : "") + transcript);
    };

    // Chrome ends recognition on a pause in speech. Restart it while the user
    // still wants the mic on, but never while the AI is talking.
    rec.onend = () => {
      if (listeningRef.current && !unmountedRef.current) {
        try { rec.start() } catch { /* ignore */ }
      }
    };

    rec.onerror = () => {};

    recognitionRef.current = rec;

    return () => {
      rec.onend = null;
      try { rec.stop() } catch { /* ignore */ }
      recognitionRef.current = null;
    };
  }, []);

  const toggleMic = () => {
    if (micOn) stopMic(); else startMic();
    setMicOn(!micOn);
  };

  // -- Camera --

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOn(false);
  };

  const toggleCamera = async () => {
    if (cameraOn) { stopCamera(); return; }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });

      // The user may have navigated away while the permission prompt was open.
      if (unmountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      setCameraOn(true);
    } catch {
      setCameraOn(false);
      setError("Could not access your camera. Check your browser permissions.");
    }
  };

  // Attach the stream once the <video> element exists, rather than guessing
  // with a setTimeout that could fire before React had rendered it.
  useEffect(() => {
    if (cameraOn && streamRef.current && userVideoRef.current) {
      userVideoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOn]);

  /**
   * Release the camera, microphone and any queued speech when leaving the page.
   * Without this the camera light stayed on and the AI kept talking after the
   * candidate had navigated away.
   */
  useEffect(() => {
    return () => {
      unmountedRef.current = true;
      listeningRef.current = false;

      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;

      try { recognitionRef.current?.stop() } catch { /* ignore */ }

      window.speechSynthesis?.cancel();
    };
  }, []);

  // -- Countdown --

  useEffect(() => {
    if (!timerActive) return;

    const id = setInterval(
      () => setTimeLeft((remaining) => (remaining <= 1 ? 0 : remaining - 1)),
      1000
    );

    return () => clearInterval(id);
  }, [timerActive]);

  // -- Voices --

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;

    const load = () => {
      const voices = synth.getVoices();
      if (!voices.length) return;

      const female = voices.find((voice) => /zira|samantha|female/i.test(voice.name));
      const male = voices.find((voice) => /david|mark|male/i.test(voice.name));

      if (female) { setSelectedVoice(female); setVoiceGender("female"); }
      else if (male) { setSelectedVoice(male); setVoiceGender("male"); }
      else { setSelectedVoice(voices[0]); setVoiceGender("female"); }
    };

    load();

    // addEventListener rather than onvoiceschanged=, so we neither clobber
    // another listener nor leak this one.
    synth.addEventListener?.("voiceschanged", load);

    return () => synth.removeEventListener?.("voiceschanged", load);
  }, []);

  const speakText = (text) =>
    new Promise((resolve) => {
      const synth = window.speechSynthesis;
      const voice = voiceRef.current;

      if (!synth || !voice || !text?.trim() || unmountedRef.current) { resolve(); return; }

      synth.cancel();

      setTimeout(() => {
        if (unmountedRef.current) { resolve(); return; }

        const utter = new SpeechSynthesisUtterance(
          text.replace(/,/g, ", ... ").replace(/\./g, ". ... ")
        );

        utter.voice = voice;
        utter.rate = 0.92;
        utter.pitch = 1.05;
        utter.volume = 1;

        let settled = false;

        const finish = () => {
          if (settled) return;
          settled = true;

          aiVideoRef.current?.pause();
          setIsAIPlaying(false);

          if (micOnRef.current) startMic();

          setTimeout(() => { setSubtitle(""); resolve(); }, 300);
        };

        utter.onstart = () => {
          setIsAIPlaying(true);
          stopMic();
          aiVideoRef.current?.play().catch(() => {});
        };

        utter.onend = finish;

        // Without an error handler a failed utterance never resolves and the
        // interview hangs forever on the await.
        utter.onerror = finish;

        setSubtitle(text);
        synth.speak(utter);
      }, 150);
    });

  // -- Spoken intro and questions --

  useEffect(() => {
    if (!selectedVoice || introSpoken) return;

    const runIntro = async () => {
      setIntroSpoken(true);

      await new Promise((resolve) => setTimeout(resolve, 1200));
      await speakText(
        "Welcome " + (user?.name?.split(" ")[0] ?? "there") + "! Let's begin your interview."
      );
      await new Promise((resolve) => setTimeout(resolve, 900));

      spokenQuestionRef.current = interviewData.question.question;
      await speakText(interviewData.question.question);
    };

    runIntro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVoice, introSpoken]);

  useEffect(() => {
    if (!selectedVoice || !introSpoken || !question?.question) return;

    // Never re-read a question we have already spoken (the intro reads the
    // first one).
    if (spokenQuestionRef.current === question.question) return;
    spokenQuestionRef.current = question.question;

    let cancelled = false;

    (async () => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      if (!cancelled) await speakText(question.question);
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question, selectedVoice, introSpoken]);

  // -- Answer submission --

  const handleSubmitCode = (code) => {
    setAnswer((prev) => {
      const separator = prev.trim() ? "\n\n--- Code ---\n" : "--- Code ---\n";
      return prev + separator + code;
    });

    setCodeOpen(false);
  };

  const applyResult = async (result) => {
    setFeedback(result.feedback ?? null);
    await new Promise((resolve) => setTimeout(resolve, 700));

    if (result.completed) {
      await speakText(
        result.feedback?.feedback ||
        "Great job! Your interview is complete. Preparing your report now."
      );

      navigate("/interview/" + interviewData.interviewId + "/report");
      return;
    }

    await speakText(
      result.feedback?.feedback || "Noted your answer. Let's move to the next question."
    );

    if (unmountedRef.current) return;

    showQuestion(result.currentQuestion, result.question);
  };

  /**
   * Move to a question and restart its countdown together, so the timer can
   * never briefly show the previous question's value.
   */
  const showQuestion = (index, next) => {
    currentIndexRef.current = index;
    setQuestion(next);
    setTimeLeft(next?.timer || 60);
    setTimerActive(true);
    setCurrentIndex(index);
    setAnswer("");
    setFeedback(null);
  };

  /**
   * The server already has an answer for this turn, or is still scoring one.
   *
   * That happens when a response is lost: the gateway gave up while scoring
   * carried on, or another tab answered first. Sending the answer again used to
   * save it as the answer to the next question, so instead wait for the server
   * to move on and continue from wherever it is.
   */
  const recoverTurn = async (index) => {
    setNotice("Your answer is still being saved. Waiting for it to finish…");

    const deadline = Date.now() + RECOVERY_TIMEOUT_MS;

    while (!unmountedRef.current) {
      let interview = null;

      try {
        interview = (await getInterview(interviewData.interviewId))?.interview ?? null;
      } catch {
        // A failed poll says nothing about the turn; try again until the deadline.
      }

      if (unmountedRef.current) return;

      if (interview?.status === "completed") {
        navigate("/interview/" + interviewData.interviewId + "/report");
        return;
      }

      if (interview && interview.currentQuestion > index) {
        showQuestion(interview.currentQuestion, interview.questions[interview.currentQuestion]);
        setNotice("Your previous answer was already saved, so we moved on to the next question.");
        return;
      }

      if (Date.now() >= deadline) break;

      await new Promise((resolve) => setTimeout(resolve, RECOVERY_POLL_MS));
    }

    if (unmountedRef.current) return;

    // The server never moved on, so the earlier attempt did not save. Keep the
    // typed answer and let the candidate send it again.
    setNotice("");
    setTimeLeft(question?.timer || 60);
    setTimerActive(true);
    setError("Your answer could not be saved. Please submit it again.");
  };

  /**
   * One submission path for both the button and the expiring timer.
   *
   * `submittingRef` stops the countdown reaching zero mid-request and sending
   * the same answer twice, and a failure now keeps the typed answer on screen
   * to be retried instead of losing it to a crash.
   */
  const handleSubmit = async ({ auto = false, announce = auto } = {}) => {
    if (submittingRef.current) return;

    const typed = (answerRef.current || "").trim();
    const finalAnswer = typed || (auto ? "No answer provided. Time over." : "");

    if (!finalAnswer) return;

    // The question this answer belongs to, fixed before anything awaits.
    const questionIndex = currentIndexRef.current;

    submittingRef.current = true;
    setTimerActive(false);
    setLoading(true);
    setError("");
    setMarkerBusy(false);
    setCopied(false);
    setNotice("");

    try {
      if (announce) await speakText("Time is up. Submitting your answer now.");

      const result = await submitAnswer({
        interviewId: interviewData.interviewId,
        answer: finalAnswer,
        questionIndex,
      });

      await applyResult(result);
    } catch (submitError) {
      if (hasErrorCode(submitError, "QUESTION_MISMATCH") || hasErrorCode(submitError, "ANSWER_IN_PROGRESS")) {
        await recoverTurn(questionIndex);
        return;
      }

      setError(
        isRateLimited(submitError)
          ? errorMessage(submitError, "The AI is busy. Wait a moment and submit again.")
          : errorMessage(submitError, "Could not submit your answer. Please try again.")
      );
      setMarkerBusy(isRateLimited(submitError));
    } finally {
      submittingRef.current = false;
      if (!unmountedRef.current) setLoading(false);
    }
  };

  const submit = () => handleSubmit();

  /**
   * "Submit again" after a rate limit. When the countdown had run out, the
   * first attempt was the automatic one, so the retry is too: with nothing
   * typed, a manual submit would do nothing.
   */
  const submitAgain = () => handleSubmit({ auto: timeLeft === 0, announce: false });

  const copyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(answerRef.current || "");
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  /**
   * "Skip question", which the redesign puts beside Submit.
   *
   * It takes the path the expiring countdown already takes — the same sentinel
   * answer, the same scoring call, the same advance — minus the spoken "time is
   * up", which would be untrue when the candidate chose to move on. No new
   * request, no new charge: the interview was paid for at the start.
   */
  const skipQuestion = () => handleSubmit({ auto: true, announce: false });

  useEffect(() => {
    if (timeLeft !== 0 || submittingRef.current) return;

    handleSubmit({ auto: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft]);

  /**
   * Mic, camera and code. On a wide screen they sit under your own tile in the
   * left column; on a phone they are pinned above Submit, as the spec asks.
   * Only one copy is ever displayed, so assistive technology meets one.
   */
  const mediaControls = (
    <>
      <button
        type="button"
        onClick={toggleMic}
        aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
        aria-pressed={micOn}
        title={micOn ? "Mute microphone" : "Unmute microphone"}
        className={`flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-[4px] border px-[var(--space-2)] font-display text-[12px] ${
          micOn
            ? "border-[var(--color-accent-600)] bg-[var(--ink-accent-tint)] text-[var(--color-accent-200)]"
            : "border-[rgba(243,242,242,0.22)] text-[var(--ink-text-72)] hover:bg-[rgba(243,242,242,0.07)]"
        }`}
      >
        {showMicon ? (
          <Mic size={15} strokeWidth={1.6} aria-hidden="true" />
        ) : (
          <MicOff size={15} strokeWidth={1.6} aria-hidden="true" />
        )}
        {micOn ? "Mic on" : "Mic off"}
      </button>

      <button
        type="button"
        onClick={toggleCamera}
        aria-label={cameraOn ? "Turn camera off" : "Turn camera on"}
        aria-pressed={cameraOn}
        title={cameraOn ? "Turn camera off" : "Turn camera on"}
        className={`flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-[4px] border px-[var(--space-2)] font-display text-[12px] ${
          cameraOn
            ? "border-[var(--color-accent-600)] bg-[var(--ink-accent-tint)] text-[var(--color-accent-200)]"
            : "border-[rgba(243,242,242,0.22)] text-[var(--ink-text-72)] hover:bg-[rgba(243,242,242,0.07)]"
        }`}
      >
        {cameraOn ? (
          <Video size={15} strokeWidth={1.6} aria-hidden="true" />
        ) : (
          <VideoOff size={15} strokeWidth={1.6} aria-hidden="true" />
        )}
        Camera
      </button>

      <button
        type="button"
        onClick={() => setCodeOpen((was) => !was)}
        aria-label={codeOpen ? "Back to your answer" : "Open code editor"}
        aria-pressed={codeOpen}
        title={codeOpen ? "Back to your answer" : "Open code editor"}
        className={`flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-[4px] border px-[var(--space-2)] font-display text-[12px] ${
          codeOpen
            ? "border-[var(--color-accent-600)] bg-[var(--ink-accent-tint)] text-[var(--color-accent-200)]"
            : "border-[rgba(243,242,242,0.22)] text-[var(--ink-text-72)] hover:bg-[rgba(243,242,242,0.07)]"
        }`}
      >
        <Code size={15} strokeWidth={1.6} aria-hidden="true" />
        Code
      </button>
    </>
  );

  return (
    <div className='flex min-h-screen flex-col bg-[var(--color-ink)] text-[var(--ink-text)]'>

      {/* ── header ───────────────────────────────────────────────── */}
      <header className='flex flex-wrap items-center gap-[var(--space-4)] border-b border-[rgba(243,242,242,0.14)] px-[var(--space-3)] py-[var(--space-3)] md:px-[var(--space-6)]'>
        <div className='flex items-center gap-[var(--space-2)] max-md:hidden'>
          <span
            aria-hidden="true"
            className='grid h-[26px] w-[26px] place-items-center rounded-[2px] border border-[var(--color-accent-400)] font-display text-[15px] leading-none text-[var(--color-accent-300)]'
          >
            F
          </span>
          <span className='font-display text-[16px] font-semibold tracking-[-0.01em]'>FresherAI</span>
        </div>

        <span className='h-5 w-px bg-[rgba(243,242,242,0.18)] max-md:hidden' aria-hidden="true" />

        {/* On a phone the header carries the count; the role and type are left to the setup screen. */}
        <span className='flex-1 whitespace-nowrap text-[11px] uppercase tracking-[0.1em] text-[var(--color-accent-300)] md:hidden'>
          Question {currentIndex + 1} of {interviewData.totalQuestions}
        </span>

        <div className='flex min-w-0 flex-1 flex-wrap items-baseline gap-[var(--space-2)] max-md:hidden'>
          <span className='text-[13px] text-[var(--ink-text-60)]'>
            {interviewData.type === "hr" ? "HR interview" : "Technical interview"}
          </span>
          {interviewData.role && <span className='font-display text-[16px]'>{interviewData.role}</span>}
          {question.difficulty && (
            <span className='whitespace-nowrap rounded-[2px] border border-[var(--color-accent-700)] px-[6px] py-[2px] text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-300)]'>
              {question.difficulty}
            </span>
          )}
        </div>

        <div className='flex items-center gap-[var(--space-4)]'>
          <Timer timeLeft={timeLeft} />
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className='cursor-pointer whitespace-nowrap rounded-[4px] border border-[rgba(243,242,242,0.25)] px-[var(--space-3)] py-[var(--space-2)] font-display text-[13px] text-[var(--ink-text)] hover:bg-[rgba(243,242,242,0.07)] max-md:min-h-11'
          >
            End session
          </button>
        </div>
      </header>

      <main className='grid flex-1 items-stretch lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]'>

        {/* ── left: the interviewer, and your own controls ────────── */}
        <section className='flex flex-col gap-[var(--space-4)] border-b border-[rgba(243,242,242,0.14)] p-[var(--space-6)] max-md:flex-row max-md:items-center max-md:p-[var(--space-3)] lg:border-b-0 lg:border-r'>
          <figure className='relative m-0 max-md:flex max-md:items-center max-md:gap-[var(--space-2)]'>
            <video
              src={videoSource}
              ref={aiVideoRef}
              muted
              playsInline
              preload="auto"
              loop
              className='aspect-[4/3] w-full rounded-[2px] border border-[rgba(243,242,242,0.18)] object-cover max-md:aspect-square max-md:h-[56px] max-md:w-[56px]'
              style={{ filter: "sepia(0.18) saturate(0.85) contrast(1.05)" }}
            />

            {isAIPlaying && (
              <div className='absolute bottom-[var(--space-3)] left-[var(--space-3)] max-md:static inline-flex items-center gap-[6px] rounded-[2px] border border-[var(--color-accent-700)] bg-[rgba(26,25,24,0.82)] px-[var(--space-2)] py-[4px]'>
                <span className='motion-keep inline-flex h-[11px] items-end gap-[2px]' aria-hidden="true">
                  {[1, 2, 3].map((bar) => (
                    <i
                      key={bar}
                      className='block h-[11px] w-[2px] origin-bottom bg-[var(--color-accent-300)]'
                      style={{ animation: `speakingBar${bar} 0.9s ease-in-out infinite` }}
                    />
                  ))}
                </span>
                <span className='text-[11px] uppercase tracking-[0.06em] text-[var(--color-accent-200)]'>Speaking</span>
              </div>
            )}
          </figure>

          {/* The interviewer's last line, as a subtitle rather than a centred grey box. */}
          <AnimatePresence mode="wait">
            {subtitle && (
              <motion.p
                key={subtitle}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className='m-0 border-l border-[var(--color-accent-500)] pl-[var(--space-3)] text-[14px] italic leading-[1.7] text-[var(--ink-text-78)] max-md:hidden'
              >
                {subtitle}
              </motion.p>
            )}
          </AnimatePresence>

          <div className='mt-auto flex flex-col gap-[var(--space-3)] max-md:ml-auto max-md:mt-0'>
            <div className='flex items-center gap-[var(--space-3)]'>
              {cameraOn ? (
                <video
                  ref={userVideoRef}
                  autoPlay
                  muted
                  playsInline
                  aria-label="Your camera"
                  className='h-[38px] w-[38px] scale-x-[-1] rounded-full border border-[rgba(243,242,242,0.25)] object-cover'
                  style={{ filter: "sepia(0.18) saturate(0.85) contrast(1.05)" }}
                />
              ) : (
                <span className='grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-[rgba(243,242,242,0.25)] font-display text-[14px]'>
                  {initials}
                </span>
              )}

              <span className='flex min-w-0 flex-1 flex-col max-md:hidden'>
                <span className='truncate text-[13px]'>{user?.name ?? "You"}</span>
                <span className='text-[11px] text-[var(--ink-text-50)]'>
                  {cameraOn ? "Camera on" : "Camera off"}
                  {" · "}
                  {showMicon ? "mic live" : micOn ? "mic paused" : "mic off"}
                </span>
              </span>
            </div>

            <div className='flex gap-[var(--space-2)] max-md:hidden'>{mediaControls}</div>
          </div>
        </section>

        {/* ── right: the question, and your answer ────────────────── */}
        <section className='relative flex flex-col gap-[var(--space-4)] p-[var(--space-3)] md:overflow-hidden md:p-[var(--space-8)]'>
          <span
            aria-hidden="true"
            className='tnum pointer-events-none absolute right-[var(--space-6)] top-[-18px] hidden font-display text-[190px] font-normal leading-none text-[var(--color-accent)] opacity-10 md:block'
          >
            {String(currentIndex + 1).padStart(2, "0")}
          </span>

          <motion.div
            key={currentIndex}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className='relative'
          >
            {/* The count is the progress, which is why the progress bar is gone. */}
            <div className='mb-[var(--space-3)] flex items-center gap-[var(--space-3)] max-md:hidden'>
              <span className='whitespace-nowrap text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-300)]'>
                Question {currentIndex + 1} of {interviewData.totalQuestions}
              </span>
              <span className='h-px flex-1 bg-[rgba(243,242,242,0.16)]' aria-hidden="true" />
            </div>

            <h1
              className='m-0 max-w-[760px] font-display text-[25px] font-normal leading-[1.18] tracking-[-0.015em] sm:text-[34px]'
              style={{ textWrap: "pretty" }}
            >
              {question.question}
            </h1>
          </motion.div>

          {subtitle && (
            <p className='relative m-0 border-l border-[var(--color-accent-500)] pl-[var(--space-3)] text-[14px] italic leading-[1.7] text-[var(--ink-text-78)] md:hidden'>
              {subtitle}
            </p>
          )}

          {codeOpen ? (
            <CodeEditor onSubmitCode={handleSubmitCode} />
          ) : (
            <div className='relative flex min-h-0 max-w-[760px] flex-1 flex-col'>
              <div className='mb-[var(--space-2)] flex flex-wrap items-baseline justify-between gap-[var(--space-2)]'>
                <label htmlFor="answer" className='text-[11px] uppercase tracking-[0.08em] text-[var(--ink-text-60)]'>
                  Your answer
                </label>
                <span className='inline-flex items-center gap-[6px] text-[11px] text-[var(--color-accent-300)]'>
                  {showMicon && (
                    <span className='h-[6px] w-[6px] rounded-full bg-[var(--color-accent-400)]' aria-hidden="true" />
                  )}
                  <span>
                    {showMicon ? "Transcribing as you speak · " : ""}
                    <span className='tnum'>{wordCount}</span>
                    {wordCount === 1 ? " word" : " words"}
                  </span>
                </span>
              </div>

              <textarea
                id="answer"
                onChange={(event) => setAnswer(event.target.value)}
                value={answer}
                onKeyDown={(event) => {
                  if (event.ctrlKey && event.key === "Enter") submit()
                }}
                placeholder='Write your answer here… or speak if your mic is on'
                className='min-h-[220px] w-full flex-1 resize-none rounded-[4px] border border-[rgba(243,242,242,0.18)] bg-[rgba(243,242,242,0.04)] px-[var(--space-5)] py-[var(--space-4)] text-[15px] leading-[1.75] text-[var(--ink-text-90)] caret-[var(--color-accent-300)] outline-none placeholder:text-[var(--ink-text-38)] focus:border-[var(--color-accent-500)]'
                style={{ textAlign: "justify", hyphens: "auto" }}
              />
            </div>
          )}

          {markerBusy ? (
            <div
              role="alert"
              className='relative max-w-[760px] rounded-[4px] border border-[var(--color-accent-500)] border-l-[3px] border-l-[var(--color-accent)] bg-[rgba(182,130,53,0.1)] px-[var(--space-4)] py-[var(--space-3)]'
            >
              <p className='m-0 font-display text-[16px] font-semibold text-[var(--color-accent-200)]'>
                The marker is busy — your answer is safe
              </p>
              <p className='m-0 mt-[4px] text-[13px] leading-[1.6] text-[var(--ink-text-78)]'>
                Your answer is kept as written and the countdown is paused. The interview was paid for when it began,
                so submitting again costs nothing.
              </p>
              <div className='mt-[var(--space-3)] flex flex-wrap gap-[var(--space-2)]'>
                <button
                  type="button"
                  onClick={submitAgain}
                  disabled={loading}
                  className='min-h-[36px] max-md:min-h-11 cursor-pointer rounded-[4px] border border-[var(--color-accent-500)] bg-[rgba(182,130,53,0.14)] px-[var(--space-3)] font-display text-[13px] font-semibold text-[var(--color-accent-200)] hover:bg-[rgba(182,130,53,0.22)] disabled:cursor-not-allowed disabled:opacity-45'
                >
                  {loading ? "Submitting…" : "Submit again"}
                </button>
                {answer.trim() && (
                  <button
                    type="button"
                    onClick={copyAnswer}
                    className='min-h-[36px] max-md:min-h-11 cursor-pointer rounded-[4px] border border-[var(--ink-rule-strong)] px-[var(--space-3)] font-display text-[13px] text-[var(--ink-text)] hover:bg-[rgba(243,242,242,0.07)]'
                  >
                    {copied ? "Copied" : "Copy my answer"}
                  </button>
                )}
              </div>
            </div>
          ) : error && (
            <p
              role="alert"
              className='relative m-0 max-w-[760px] rounded-[4px] border border-[var(--color-accent-500)] bg-[rgba(182,130,53,0.1)] px-[var(--space-4)] py-[var(--space-2)] text-[13px] text-[var(--color-accent-200)]'
            >
              {error}
            </p>
          )}

          {notice && (
            <p
              role="status"
              className='relative m-0 max-w-[760px] rounded-[4px] border border-[rgba(243,242,242,0.18)] px-[var(--space-4)] py-[var(--space-2)] text-[13px] text-[var(--ink-text-72)]'
            >
              {notice}
            </p>
          )}

          <AnimatePresence>
            {feedback && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.2 }}
                className='relative max-h-40 max-w-[760px] overflow-y-auto border-l-2 border-[var(--color-accent-400)] pl-[var(--space-3)]'
              >
                <p className='m-0 mb-[var(--space-1)] text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-300)]'>
                  Feedback
                </p>
                <p className='m-0 text-[14px] leading-[1.7] text-[var(--ink-text-78)]'>{feedback.feedback}</p>
              </motion.div>
            )}
          </AnimatePresence>

          <div className='relative flex max-w-[760px] flex-wrap items-center justify-between gap-[var(--space-4)] border-t border-[rgba(243,242,242,0.16)] pt-[var(--space-3)] max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-[var(--space-3)] max-md:gap-[var(--space-2)] max-md:bg-[var(--color-ink)] max-md:px-[var(--space-3)] max-md:pb-[var(--space-3)]'>
            <div className='flex w-full gap-[var(--space-2)] md:hidden'>{mediaControls}</div>

            <span className='hidden text-[12px] text-[var(--ink-text-55)] sm:block'>
              Press{" "}
              <span className='rounded-[2px] border border-[rgba(243,242,242,0.25)] px-[5px] py-[1px] text-[11px]'>
                Ctrl
              </span>
              {" + "}
              <span className='rounded-[2px] border border-[rgba(243,242,242,0.25)] px-[5px] py-[1px] text-[11px]'>
                Enter
              </span>
              {" to submit"}
            </span>

            <div className='ml-auto flex items-center gap-[var(--space-3)] max-md:w-full'>
              <button
                type="button"
                onClick={skipQuestion}
                disabled={loading}
                className='min-h-[44px] cursor-pointer px-[var(--space-1)] font-display text-[13px] text-[var(--color-accent-300)] hover:text-[var(--color-accent-200)] disabled:opacity-45'
              >
                Skip question
              </button>

              <button
                type="button"
                onClick={submit}
                disabled={loading || !answer.trim()}
                className='flex min-h-[44px] cursor-pointer items-center justify-center gap-[6px] rounded-[4px] border border-[var(--color-accent-500)] px-[var(--space-4)] font-display text-[14px] text-[var(--color-accent-200)] hover:bg-[var(--ink-accent-tint)] disabled:opacity-45 max-md:min-h-[48px] max-md:flex-1'
              >
                {loading ? "Submitting…" : "Submit answer"}
                {!loading && <ArrowRight size={15} strokeWidth={1.6} aria-hidden="true" />}
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

export default Step2interview
