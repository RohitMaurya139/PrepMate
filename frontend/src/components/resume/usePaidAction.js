import { useRef, useState } from "react";
import { errorMessage, isInsufficientCoins } from "../../utils/axios";

const IDLE = { busy: false, data: null, error: null, version: 0 };

/**
 * One paid AI request (a draft score, a tailoring). Its result is kept until
 * `clear()`, so closing a dialog never throws away something the user paid
 * for. A reply that lands after `clear()` still updates the coin balance, but
 * its data is ignored. `version` changes with every new result, so a view
 * built from one result can reset when the next arrives.
 */
export const usePaidAction = (request, onBalance) => {
  const [state, setState] = useState(IDLE);
  const generation = useRef(0);

  const run = async (...args) => {
    const current = (generation.current += 1);

    setState((previous) => ({ ...previous, busy: true, error: null }));

    try {
      const response = await request(...args);

      onBalance?.(response?.interviewCoin);

      if (current === generation.current) {
        setState((previous) => ({ busy: false, data: response?.data ?? null, error: null, version: previous.version + 1 }));
      }
    } catch (error) {
      if (current !== generation.current) return;

      setState((previous) => ({
        ...previous,
        busy: false,
        error: {
          message: errorMessage(error, "The AI couldn't do this right now. Please try again."),
          needsCoins: isInsufficientCoins(error),
        },
      }));
    }
  };

  const clear = () => {
    generation.current += 1;
    setState((previous) => ({ ...IDLE, version: previous.version + 1 }));
  };

  return { ...state, run, clear };
};
