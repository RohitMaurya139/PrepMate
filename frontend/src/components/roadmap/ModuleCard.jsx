import { useId, useState } from 'react';
import { AnimatePresence, motion } from "motion/react";
import { FiBookOpen, FiChevronDown, FiChevronUp, FiClock, FiYoutube } from 'react-icons/fi';

const difficultyColor = { Easy: "#34d399", Medium: "#a78bfa", Hard: "#f87171" };

/**
 * A resource link. Renders nothing when the URL is missing -- an <a> with an
 * empty href navigates to the current page, which looked like the app
 * reloading itself when the model returned no link for a module.
 */
function ResourceLink({ href, icon: Icon, label, className }) {
    if (!href) return null;

    return (
        <motion.a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            className={className}
        >
            <Icon size={12} aria-hidden="true" /> {label}
        </motion.a>
    );
}

function ModuleCard({ mod, index }) {
    const [open, setOpen] = useState(false);
    const panelId = useId();
    const hasResources = Boolean(mod.youtube || mod.article);

    return (
        <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.06, duration: 0.35 }}
            whileHover={{ y: -2 }}
            className='relative overflow-hidden bg-[#000000]/90 backdrop-blur-2xl border border-white/10 rounded-xl shadow-[0_4px_18px_rgba(0,0,0,0.2)] hover:border-white/20 transition-all'>
            <div className='absolute inset-0 bg-gradient-to-br from-white/[0.07] via-transparent to-transparent pointer-events-none' />

            {/* A real button: the whole card used to be a clickable div that
                keyboard and screen-reader users could not open. */}
            <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                aria-controls={panelId}
                className='relative flex w-full items-center gap-3 p-4 text-left cursor-pointer select-none rounded-xl focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/60'>
                <span className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-sm font-bold bg-white/5 border border-white/10"
                    style={{ color: difficultyColor[mod.difficulty] }}>{index + 1}</span>

                <span className='flex-1 min-w-0'>
                    <span className='block text-sm font-medium text-white truncate'>{mod.title}</span>
                    <span className='flex items-center gap-1.5 mt-0.5'>
                        <FiClock size={10} className="text-white/30" aria-hidden="true" />
                        <span className='text-xs text-white/35'>{mod.duration}</span>
                    </span>
                </span>

                <span className='flex items-center gap-2'>
                    <span className="text-xs font-medium hidden sm:block" style={{ color: difficultyColor[mod.difficulty] }}>
                        {mod.difficulty}
                    </span>
                    {open
                        ? <FiChevronUp size={14} className="text-white/30" aria-hidden="true" />
                        : <FiChevronDown size={14} className="text-white/30" aria-hidden="true" />
                    }
                </span>
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        id={panelId}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className='overflow-hidden'>
                        <div className='relative px-4 pb-4 pt-0 border-t border-white/8'>

                            <p className='text-xs text-white/45 mt-3 mb-3 leading-relaxed'>{mod.description}</p>

                            <div className='flex gap-2 flex-wrap'>
                                <ResourceLink
                                    href={mod.youtube}
                                    icon={FiYoutube}
                                    label="Watch Tutorial"
                                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-red-500/25 text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors"
                                />

                                <ResourceLink
                                    href={mod.article}
                                    icon={FiBookOpen}
                                    label="Read Article"
                                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-white/10 text-white/45 bg-white/5 hover:bg-white/10 transition-colors"
                                />

                                {!hasResources && (
                                    <span className='text-xs text-white/30'>No linked resources for this module.</span>
                                )}
                            </div>

                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

        </motion.div>
    )
}

export default ModuleCard
