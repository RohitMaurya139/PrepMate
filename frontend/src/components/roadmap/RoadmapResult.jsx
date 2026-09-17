import { motion } from "motion/react";
import { FiCheckCircle, FiClock, FiMap, FiTarget, FiX } from 'react-icons/fi';
import ModuleCard from './ModuleCard';

function RoadmapResult({ roadmap, onClear }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className='relative overflow-hidden bg-[#000000]/90 backdrop-blur-2xl border border-white/10 rounded-2xl p-5 mb-5 shadow-[0_8px_32px_rgba(0,0,0,0.22)]'>
        <div className='absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-transparent pointer-events-none' />

        <div className='relative flex items-start justify-between mb-4'>
          <div>
            <p className='text-xs text-white/35 tracking-widest uppercase mb-1'>Your Roadmap</p>
            <h2 className='text-xl font-bold text-white'>{roadmap.title}</h2>
            <p className='text-sm text-white/45 mt-0.5'>
              {roadmap.role && <>{roadmap.role} · </>}
              Target: <span className="text-violet-400 font-medium">{roadmap.targetPackage}</span>
              {roadmap.useResume && (
                <span className='ml-2 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300'>Personalised</span>
              )}
            </p>
          </div>
          <button type="button" onClick={onClear} aria-label="Clear roadmap" title="Clear" className='text-white/30 hover:text-white/70 transition-colors mt-0.5'>
            <FiX size={16} aria-hidden="true" />
          </button>
        </div>

        <div className='relative grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3'>
          {[
            // The level says where the plan starts; the server derives it rather than trusting the model.
            { icon: FiTarget, label: "Starts at", value: roadmap.level },
            { icon: FiClock, label: "Duration", value: roadmap.duration },
            { icon: FiCheckCircle, label: "Modules", value: `${roadmap.modules.length} topics` },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className='rounded-xl p-3 bg-white/5 border border-white/8'>
              <div className='flex items-center gap-1.5 mb-1'>
                <Icon size={11} className="text-white/30" aria-hidden="true" />
                <span className='text-xs text-white/30'>{label}</span>
              </div>
              <p className='text-sm font-semibold text-white'>{value}</p>
            </div>
          ))}
        </div>

        {/* Only roadmaps with computed lengths were sized to this assumption. */}
        {Number.isFinite(roadmap.totalWeeks) && (
          <p className='relative mt-3 text-[11px] text-white/35'>Durations assume about 10 hours of study a week.</p>
        )}
      </motion.div>

      <div className='mb-4'>
        <p className='text-xs text-black/40 font-semibold uppercase tracking-widest mb-3 flex items-center gap-2'>
          <FiMap size={12} aria-hidden="true" /> Learning Modules
        </p>
        <div className='flex flex-col gap-2'>
          {roadmap.modules.map((m, i) => (
            <ModuleCard key={`${i}-${m.title}`} mod={m} index={i} />
          ))}
        </div>
      </div>

    </motion.div>
  )
}

export default RoadmapResult
