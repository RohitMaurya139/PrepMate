import { useEffect, useRef } from 'react'
import { useState } from 'react'
import maleVideo from "../../assets/male-ai.mp4"
import femaleVideo from "../../assets/female-ai.mp4"
import { AnimatePresence, motion } from "motion/react"
import { FiArrowRight, FiCamera, FiCameraOff, FiClock, FiCode, FiMessageSquare, FiMic, FiMicOff } from 'react-icons/fi'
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
  const progress = ((currentIndex + 1) / (interviewData.totalQuestions)) * 100
  const showMicon = micOn && !isAIPlaying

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
  const handleSubmit = async ({ auto = false } = {}) => {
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
    setNotice("");

    try {
      if (auto) await speakText("Time is up. Submitting your answer now.");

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
    } finally {
      submittingRef.current = false;
      if (!unmountedRef.current) setLoading(false);
    }
  };

  const submit = () => handleSubmit();

  useEffect(() => {
    if (timeLeft !== 0 || submittingRef.current) return;

    handleSubmit({ auto: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft]);

  return (
    <div className='min-h-screen bg-white flex items-center justify-center p-3 sm:p-5'>


      {codeOpen && <CodeEditor onClose={()=>setCodeOpen(false)} onSubmitCode={handleSubmitCode} />}

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className='w-full max-w-5xl bg-[#0E1016] border border-white/10 rounded-2xl sm:rounded-[24px] overflow-hidden shadow-[0_0_60px_rgba(255,255,255,.03)] grid lg:grid-cols-[36%_64%]'>
        {/* left */}

        <div className='flex flex-col border-b lg:border-b-0 lg:border-r border-white/8 p-4 sm:p-5 gap-3'>

          {/* Ai Video */}
          <div className='relative rounded-xl overflow-hidden bg-black aspect-video'>
            <video
              src={videoSource}
              ref={aiVideoRef}
              muted
              playsInline
              preload="auto"
              loop
              className="w-full h-full object-cover"
            />
            {isAIPlaying && (
              <div className='absolute bottom-2 left-2 flex items-center gap-1.5 bg-black/60 backdrop-blur-sm rounded-full px-2.5 py-1'>
                <div className='flex gap-0.5 items-end h-3'>
                  {[1, 2, 3].map(i => (
                    <motion.div
                      key={i}
                      className="w-0.5 bg-white rounded-full"
                      animate={{ height: ["4px", "12px", "4px"] }}
                      transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
                    />
                  ))}
                </div>
                <span className='text-[10px] text-white/80'>AI Speaking</span>
              </div>
            )}
          </div>

          <div className='min-h-[52px] flex items-center'>
            <AnimatePresence>
              {subtitle &&
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className='w-full rounded-xl bg-white/5 border border-white/8 px-3 py-2'>
                  <p className="text-xs text-white/65 leading-relaxed text-center">{subtitle}</p>

                </motion.div>}

             
            </AnimatePresence>

            
          </div>


          <div className='relative rounded-xl overflow-hidden bg-[#17181E] border border-white/8 aspect-video flex items-center justify-center'>
            {cameraOn ?
              <>
                <video
                  ref={userVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                <div className='absolute top-2 left-2 bg-black/60 backdrop-blur-sm rounded-full px-2 py-0.5'>
                <span className="text-[10px] text-white/70">You</span>
                </div>
              </>
              :
              <div className='flex flex-col items-center gap-2'>
                <div className='w-14 h-14 rounded-full bg-white/10 border border-white/15 flex items-center justify-center'>
                <span className='text-2xl font-bold text-white'>{user?.name?.charAt(0).toUpperCase() ?? 'U'}</span>
                </div>
                <span className='text-xs text-white/35'>{user?.name?.split(" ")[0] ?? "You"}</span>
                </div>}     
          </div>


          <div className='flex flex-col items-center gap-1.5 pt-1'>
            <div className='flex items-center justify-center gap-3'>
              <motion.button
              onClick={toggleMic}
              aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
              aria-pressed={micOn}
              title={micOn ? "Mute microphone" : "Unmute microphone"}
              whileHover={{ scale: 1.08 }} 
              whileTap={{ scale: 0.93 }}
              className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-all ${
                  showMicon ? "bg-white/10 border-white/15 text-white" : "bg-red-500/20 border-red-500/30 text-red-400"
                }`}>
                  {showMicon ? <FiMic size={15}/> : <FiMicOff size={15}/>}

              </motion.button>

              <motion.button 
              whileHover={{ scale: 1.08 }} 
              whileTap={{ scale: 0.93 }}
              onClick={toggleCamera}
              aria-label={cameraOn ? "Turn camera off" : "Turn camera on"}
              aria-pressed={cameraOn}
              title={cameraOn ? "Turn camera off" : "Turn camera on"}
              className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-all ${
                  cameraOn ? "bg-white/10 border-white/15 text-white" : "bg-white/5 border-white/10 text-white/45 hover:text-white/70"
                }`}>
                  {cameraOn ? <FiCamera size={15}/> : <FiCameraOff size={15}/>}
                

              </motion.button>

              <motion.button 
              whileHover={{ scale: 1.08 }} 
              whileTap={{ scale: 0.93 }}
              onClick={()=>setCodeOpen(true)}
              aria-label="Open code editor"
              title="Open code editor"
              className="w-10 h-10 rounded-xl flex items-center justify-center border bg-white/5 border-white/10 text-white/45 hover:text-white/70 hover:border-white/20 transition-all">

                <FiCode size={15}/>
                
              </motion.button>


            </div>

            <div className='min-h-[14px] flex items-center justify-center'>
              {micOn && isAIPlaying && (
                <span className="text-[10px] text-red-400/80">Mic paused — AI is speaking</span>)}
            </div>

            <span className="text-[10px] text-white/35 text-center">
              Coding question? Use <FiCode size={9} className="inline -mt-0.5" /> to write &amp; add code
            </span>

          </div>

        </div>
        {/* right */}

        <div className='flex flex-col p-4 sm:p-6'>


          <div className='flex items-start justify-between mb-4'>

            <div> 
              <h2 className='text-base sm:text-lg font-semibold text-white'>
                AI Interview
              </h2>
              <div className='flex items-center gap-2 text-zinc-500 text-xs mt-0.5'>
                <FiClock size={11}/>
                <span>{question.difficulty}</span>

              </div>
            </div>

            <div className='flex flex-col items-end gap-1.5 min-w-[110px]'>
              <Timer timeLeft={timeLeft} totalTime={question.timer || 60}/>

            </div>
          </div>


          <motion.div 
          initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          className='relative overflow-hidden rounded-xl bg-[#17181E] border border-white/8 p-4 sm:p-5 mb-4'>
            <div className='absolute inset-0 bg-gradient-to-br from-white/[0.04] via-transparent to-transparent pointer-events-none'/>
            <div className='relative flex items-center gap-2.5 mb-3'>
              <div className='w-8 h-8 rounded-lg bg-white text-black flex items-center justify-center shrink-0'>
                <FiMessageSquare size={14}/>
              </div>
              <p className='text-xs text-zinc-500'>Question {currentIndex + 1}</p>
            </div>
            <p className='relative text-white text-sm sm:text-base leading-7'>
              {question.question}</p>

          </motion.div>

          <div className='mb-3'>
            <div className='flex justify-between text-[10px] text-white/35 mb-1'>
            <span>Progress</span>
            <span>{currentIndex+1}/{interviewData.totalQuestions}</span>
            </div>
            <div className='w-full h-1 rounded-full bg-white/10 overflow-hidden'>
            <div className='h-full bg-white rounded-full transition-all duration-500' style={{width: `${progress}%`}} /></div>
          </div>

          <div className='flex-1 flex flex-col min-h-0'>
            <label className='text-xs font-medium text-zinc-400 mb-1.5'>Your Answer</label>
            <textarea
            onChange={(e)=>setAnswer(e.target.value)}
            value={answer}
            rows={5}
            onKeyDown={(e)=>{if(e.ctrlKey && e.key === "Enter") submit()}}
            placeholder='Write your answer here… or speak if mic is on'
             className='flex-1 w-full rounded-xl bg-[#17181E] border border-white/8 p-4 text-sm text-white outline-none resize-none focus:border-white/25 transition placeholder-white/20'/>
          </div>

          {error && (
            <p role="alert" className='mt-3 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs text-red-300'>
              {error}
            </p>
          )}

          {notice && (
            <p role="status" className='mt-3 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs text-zinc-300'>
              {notice}
            </p>
          )}

          <div className='mt-3 min-h-[0px]'>
            <AnimatePresence>
              {feedback && (
                <motion.div 
                initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 ,y:6}}
                className='rounded-xl border border-green-500/20 bg-green-500/5 p-4 max-h-40 overflow-y-auto'>
                  <p className='text-xs uppercase tracking-widest text-green-400 mb-2'>AI Feedback</p>
                  <p className='text-sm text-zinc-300 leading-6'>{feedback.feedback}</p>

                </motion.div>)}
            </AnimatePresence>
          </div>


          <div className='flex items-center justify-between mt-4 pt-3 border-t border-white/8'>
          <span className='text-xs text-zinc-600 hidden sm:block'>
            Press{" "}
            <span className='mx-1 rounded bg-white/10 px-1.5 py-0.5 text-white text-[10px]'>
             Ctrl+Enter
            </span>to Submit
          </span>

          <motion.button 
          whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={submit}
              disabled={loading || !answer.trim()}
              className='ml-auto h-10 min-w-[150px] justify-center px-5 rounded-xl bg-white text-black text-sm font-semibold flex items-center gap-2 disabled:opacity-40 transition'

              
              >
                 {loading ? (
                <>
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-black border-t-transparent animate-spin" />
                  Submitting…
                </>
              ) : (
                <>Submit Answer <FiArrowRight size={15} /></>
              )}

          </motion.button>
          
          </div>


        </div>


      </motion.div>



    </div>
  )
}

export default Step2interview
