import { useCallback, useState } from "react";

/**
 * The most recent undoable action, for a "Removed · Undo" toast.
 *
 * `push(label, undo)` records an action; `undoLast()` runs it. Each undo
 * function checks the data is still as the action left it, so undoing never
 * discards edits made since.
 */
export function useUndo() {
  const [action, setAction] = useState(null);

  const push = useCallback((label, undo) => setAction({ label, undo, at: Date.now() }), []);

  const dismiss = useCallback(() => setAction(null), []);

  const undoLast = () => {
    action?.undo();
    setAction(null);
  };

  return { action, push, dismiss, undoLast };
}
