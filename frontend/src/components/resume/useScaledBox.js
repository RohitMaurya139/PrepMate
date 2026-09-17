import { useCallback, useState } from "react";

/**
 * Scale a fixed-width page down to fit its container.
 *
 * A CSS transform doesn't shrink an element's layout box, so the caller sizes
 * a wrapper to `width * scale` by `height * scale`; otherwise phones got a
 * page's worth of empty scroll space under the preview.
 */
export function useScaledBox(contentWidthPx) {
  const [width, setWidth] = useState(0);

  const containerRef = useCallback((node) => {
    if (!node) return undefined;

    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  const scale = width ? Math.min(1, width / contentWidthPx) : 0;

  return { containerRef, scale };
}
