import { useState } from 'react'
import Editor from '@monaco-editor/react'

/**
 * The code pane. It replaces the transcript in place — same box, same
 * position — rather than opening over it.
 *
 * It used to be a fixed, full-bleed modal with a backdrop, a blur and an
 * AnimatePresence scale-in, which hid the question the code was answering.
 * The backdrop, the panel and the animation are all gone; the pane simply
 * occupies the answer area while `codeOpen` is true.
 */
const LANG_OPTIONS = [
  { id: "javascript", label: "JavaScript" },
  { id: "python", label: "Python" },
  { id: "java", label: "Java" },
  { id: "cpp", label: "C++" },
]

const DEFAULT_CODE = {
  javascript: `// Write your solution here
function solution() {
  // your code
}`,
  python: `# Write your solution here
def solution():
    pass`,
  java: `// Write your solution here
public class Solution {
    public static void main(String[] args) {
        // your code
    }
}`,
  cpp: `// Write your solution here
#include <iostream>
using namespace std;

int main() {
    // your code
    return 0;
}`,
}

function CodeEditor({ onSubmitCode }) {
  const [lang, setLang] = useState("javascript")
  const [code, setCode] = useState(DEFAULT_CODE["javascript"])

  return (
    <div className='relative flex min-h-0 flex-1 flex-col'>
      <div className='mb-[var(--space-2)] flex flex-wrap items-center justify-between gap-[var(--space-2)]'>
        <span className='text-[11px] uppercase tracking-[0.08em] text-[var(--ink-text-60)]'>Your code</span>

        <span
          role="group"
          aria-label="Language"
          className='flex overflow-hidden rounded-[4px] border border-[rgba(243,242,242,0.2)]'
        >
          {LANG_OPTIONS.map(({ id, label }, index) => (
            <button
              key={id}
              type="button"
              aria-pressed={lang === id}
              onClick={() => {
                setLang(id)
                setCode(DEFAULT_CODE[id])
              }}
              className={`cursor-pointer px-[var(--space-2)] py-[3px] text-[11px] ${
                index > 0 ? "border-l border-[rgba(243,242,242,0.2)]" : ""
              } ${
                lang === id
                  ? "bg-[rgba(182,130,53,0.16)] text-[var(--color-accent-200)]"
                  : "text-[var(--ink-text-60)] hover:bg-[rgba(243,242,242,0.06)]"
              }`}
            >
              {label}
            </button>
          ))}
        </span>
      </div>

      <div className='min-h-[220px] flex-1 overflow-hidden rounded-[4px] border border-[rgba(243,242,242,0.18)] bg-[rgba(0,0,0,0.28)]'>
        <Editor
          height="100%"
          language={lang}
          value={code}
          onChange={(value) => setCode(value || "")}
          theme="vs-dark"
          options={{
            fontSize: 12.5,
            lineHeight: 1.85 * 12.5,
            minimap: { enabled: false },
            lineNumbers: "on",
            lineNumbersMinChars: 3,
            lineDecorationsWidth: 9,
            scrollBeyondLastLine: false,
            wordWrap: "on",
            padding: { top: 14, bottom: 14 },
            fontFamily: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
            renderLineHighlight: "none",
            cursorBlinking: "smooth",
          }}
          onMount={(_editor, monaco) => {
            // The pane already sits on ink, so Monaco must not paint its own
            // ground over it — hence the fully transparent editor and gutter.
            monaco.editor.defineTheme("fresherai-ink", {
              base: "vs-dark",
              inherit: true,
              rules: [],
              colors: {
                "editor.background": "#00000000",
                "editorGutter.background": "#00000000",
                "editorLineNumber.foreground": "#f3f2f24d",
                "editorLineNumber.activeForeground": "#facb8d",
                "editorCursor.foreground": "#e1ad66",
              },
            })
            monaco.editor.setTheme("fresherai-ink")
          }}
        />
      </div>

      <div className='mt-[var(--space-2)] flex flex-wrap items-center justify-between gap-[var(--space-3)]'>
        <span className='text-[11px] text-[var(--ink-text-50)]'>
          Your spoken answer is kept — the code is appended to it.
        </span>

        {/* The two ways out are this and the Code toggle, as the design has it. */}
        <button
          type="button"
          onClick={() => onSubmitCode?.(code)}
          className='cursor-pointer rounded-[4px] border border-[var(--color-accent-600)] px-[var(--space-3)] py-[var(--space-2)] font-display text-[12px] text-[var(--color-accent-200)] hover:bg-[var(--ink-accent-tint)]'
        >
          Add code to answer
        </button>
      </div>
    </div>
  )
}

export default CodeEditor
