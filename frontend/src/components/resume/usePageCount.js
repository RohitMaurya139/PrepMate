import { useCallback, useRef, useState } from "react";
import { estimatePages, pageBreakOffsets } from "./model/fit.js";

/**
 * Watch the rendered sheet's height and work out how many pages it prints on.
 *
 * Returns a callback ref for the sheet (`setSheet`) plus a ref object
 * (`sheetRef`) for printing. The height is read in a ResizeObserver callback,
 * so fonts loading or content changing re-measure without a render loop.
 */
export function usePageCount(metrics) {
  const sheetRef = useRef(null);
  const [height, setHeight] = useState(0);

  const setSheet = useCallback((node) => {
    sheetRef.current = node;

    if (!node) return undefined;

    const observer = new ResizeObserver(() => setHeight(node.offsetHeight));
    observer.observe(node);

    return () => {
      observer.disconnect();
      sheetRef.current = null;
    };
  }, []);

  const pages = height ? estimatePages(height, metrics) : 1;

  return { sheetRef, setSheet, height, pages, offsets: pageBreakOffsets(pages, metrics) };
}
