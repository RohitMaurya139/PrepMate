/**
 * Recovering from a page chunk that no longer exists.
 *
 * Every page ships as its own JavaScript file with a content hash in the name.
 * A tab opened before a deploy still asks for the old names, and once those
 * files are gone the page can't load: before this, the app went blank. A reload
 * picks up the new build. The guard makes sure a chunk that is genuinely broken
 * can never reload the page in a loop.
 */

const RELOAD_KEY = "fresherai:chunk-reload-at";

/** A second reload this soon after the first means reloading didn't help. */
export const RELOAD_WINDOW_MS = 30_000;

const CHUNK_ERROR_PATTERNS = [
  /Failed to fetch dynamically imported module/i, // Chrome, Edge
  /error loading dynamically imported module/i, // Firefox
  /Importing a module script failed/i, // Safari
  /Unable to preload CSS/i, // Vite's stylesheet preloader
  /Loading (CSS )?chunk \S+ failed/i,
];

/** True for the errors browsers and Vite raise when a page's JavaScript or CSS file can't be fetched. */
export const isChunkLoadError = (error) => {
  if (!error) return false;
  if (error.name === "ChunkLoadError") return true;

  const message = typeof error === "string" ? error : String(error.message ?? "");

  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
};

/** The tab's sessionStorage, or null where it is blocked (some private modes throw on access). */
export const browserSessionStorage = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/**
 * Reload the page for a missing chunk, at most once in RELOAD_WINDOW_MS.
 *
 * Returns true when it reloaded. False means a reload already happened moments
 * ago, or storage is unavailable so a loop couldn't be ruled out: the caller
 * should show an error with a manual Reload button instead.
 */
export const reloadOnce = ({
  storage = browserSessionStorage(),
  reload = () => window.location.reload(),
  now = Date.now(),
} = {}) => {
  try {
    const last = Number(storage.getItem(RELOAD_KEY)) || 0;

    if (now - last < RELOAD_WINDOW_MS) return false;

    storage.setItem(RELOAD_KEY, String(now));
  } catch {
    return false;
  }

  reload();

  return true;
};
