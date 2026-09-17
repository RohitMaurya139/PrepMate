import { useState } from "react";
import { flushSync } from "react-dom";
import { DENSITIES, estimatePages, nextDensity, pageMetrics } from "./model/fit.js";

/**
 * "Fit to one page": step the spacing down one density at a time, measuring
 * the rendered sheet after each step, and stop at the first that fits.
 *
 * Runs from a click, so the measuring happens in an event handler: each step
 * is committed with flushSync and read straight back from the DOM.
 */
export function useFitToPage({ sheetRef, settings, setDensity }) {
  const [state, setState] = useState({ busy: false, message: "" });

  const measure = (density) => {
    const node = sheetRef.current;
    return node ? estimatePages(node.offsetHeight, pageMetrics({ ...settings, density })) : 1;
  };

  const fit = async () => {
    setState({ busy: true, message: "" });

    try {
      await document.fonts?.ready;
    } catch {
      // Measure with whatever fonts have loaded.
    }

    const startDensity = settings.density;
    let density = startDensity;
    let pages = measure(density);

    for (let next = nextDensity(density, pages); next !== null; next = nextDensity(density, pages)) {
      density = next;
      flushSync(() => setDensity(density));
      pages = measure(density);
    }

    let message = `Fits on one page with ${DENSITIES[density].label.toLowerCase()} spacing.`;

    if (pages > 1) message = "Still more than one page at the tightest spacing. Shorten or remove a few bullets.";
    else if (density === startDensity) message = "Already fits on one page.";

    setState({ busy: false, message });
  };

  return { fit, ...state };
}
