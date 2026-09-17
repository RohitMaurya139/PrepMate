import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createDraft, deleteDraft, duplicateDraft, getDraft, listDrafts, updateDraft } from "../../apis/drafts.api";
import { saveStatus } from "./builder/savedResumes.js";
import { bootPlan, retryDelay, syncFailure } from "./model/draftSync.js";
import { emptyResume, isResumeEmpty, normaliseResume } from "./model/schema.js";
import { draftKeyV1, draftKeyV2, readLocalDraft, serializeEnvelope } from "./model/storage.js";

const WRITE_DELAY_MS = 500;
const SYNC_INTERVAL_MS = 3000;

const FIRST_TITLE = "My resume";
const NEW_TITLE = "Untitled resume";

const DONE = Object.freeze({ ok: true, message: "" });

const NOT_SAVED_YET = Object.freeze({
  ok: false,
  message: "The changes to this resume aren't saved to your account yet, so it stays open. Try again in a moment.",
});

/** Statuses a save attempt leaves alone until it succeeds, so a banner doesn't flicker while saving retries. */
const STICKY = new Set(["offline", "error", "conflict"]);

/** Storage can be missing or blocked (private windows, strict settings). */
const localStorageOrNull = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** The list with one resume's summary updated or added, most recently edited first. */
const withSummary = (list, fields) => {
  const previous = list.find((item) => item.id === fields.id) ?? {};
  const known = Object.fromEntries(
    ["id", "title", "version", "createdAt", "updatedAt"].filter((key) => fields[key] !== undefined).map((key) => [key, fields[key]])
  );

  return [{ ...previous, ...known }, ...list.filter((item) => item.id !== fields.id)];
};

/** The sync state a failure leaves. A resume deleted elsewhere while open here is simply saved again. */
const syncAfter = (failure) => {
  if (failure.kind === "conflict") return { status: "conflict", message: "", currentVersion: failure.currentVersion ?? null };
  if (failure.kind === "retry") return { status: "offline", message: "", currentVersion: null };
  if (failure.kind === "missing") return { status: "idle", message: "", currentVersion: null };

  return { status: "error", message: failure.message, currentVersion: null };
};

/** Why opening, renaming or deleting a resume didn't work. */
const failed = (error) => {
  const failure = syncFailure(error);

  const messages = {
    retry: "Couldn't reach the server. Check your connection and try again.",
    missing: "That resume no longer exists. It may have been deleted on another device.",
    conflict: "This resume was changed somewhere else. Choose which version to keep first.",
  };

  return { ok: false, message: messages[failure.kind] ?? failure.message, failure };
};

/**
 * The resume being edited, kept in two places:
 * - on this device, half a second after each change, so a reload, a crash or
 *   a dropped connection loses nothing;
 * - in the account's saved resumes, at most every few seconds, one request at
 *   a time, the latest version winning.
 *
 * Every save names the version it started from. If the account has a newer
 * one (another tab or device), the save is refused and the builder asks which
 * version to keep. Saves that fail for a while (offline, server busy) stay on
 * this device and retry with backoff, and straight away when the browser comes
 * back online.
 *
 * On load, draftSync's bootPlan picks between this device's copy and the
 * saved ones. A version 1 draft from the old builder is uploaded, then its key
 * is removed. If a version 2 copy exists but can't be read (a newer builder
 * saved it), nothing is saved at all, so it is never overwritten.
 */
export const useResumeDraft = (userId) => {
  const [initial] = useState(() => readLocalDraft(localStorageOrNull(), userId));
  const [initialResume] = useState(() => initial.draft?.data ?? emptyResume());

  const [resume, setResume] = useState(initialResume);
  const [activeSection, setActiveSection] = useState(() => initial.draft?.activeSection ?? "contact");

  const [current, setCurrentState] = useState(null);
  const [drafts, setDrafts] = useState([]);
  const [limit, setLimit] = useState(10);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState({ status: "loading", message: "", currentVersion: null });
  const [syncedResume, setSyncedResume] = useState(null);
  const [tick, setTick] = useState(0);
  const [timers] = useState(() => new Set());

  const unreadable = initial.source === "unreadable";

  // Async work reads these, not the state captured when it started.
  const latest = useRef({ resume: initialResume, activeSection });
  const currentRef = useRef(null);
  const readyRef = useRef(false);
  // The resume object the account last confirmed, and one it refused (not sent again until it changes).
  const synced = useRef(null);
  const refused = useRef(null);
  const inFlight = useRef(null);
  const lastSentAt = useRef(0);
  const attempt = useRef(0);
  const blockedUntil = useRef(0);
  // The title of a resume deleted elsewhere while open here, used when it is saved again.
  const lostTitle = useRef(null);
  const booting = useRef(false);
  // The first render's state came from storage (or is empty), so there is nothing new to write.
  const skipNextWrite = useRef(true);

  const setCurrent = (value) => {
    currentRef.current = value;
    setCurrentState(value);
  };

  const markSynced = (data) => {
    synced.current = data;
    setSyncedResume(data);
  };

  const later = (callback, ms) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      callback();
    }, ms);

    timers.add(timer);
  };

  /** After a failure worth retrying: no saving for 1 s, 2 s, 4 s ... then try again. */
  const backOff = () => {
    const delay = retryDelay(attempt.current);

    attempt.current += 1;
    blockedUntil.current = Date.now() + delay;
    later(() => setTick((value) => value + 1), delay);
  };

  const recovered = () => {
    attempt.current = 0;
    blockedUntil.current = 0;
    refused.current = null;
  };

  /** Write this device's copy now. Until loading finishes it stays linked to the saved resume it had. */
  const writeLocal = () => {
    if (unreadable) return;

    const { resume: data, activeSection: section } = latest.current;
    const link = readyRef.current
      ? currentRef.current
      : { id: initial.draft?.draftId ?? null, version: initial.draft?.serverVersion ?? null };
    const pending = readyRef.current ? data !== synced.current : Boolean(initial.draft?.pending) || data !== initialResume;

    try {
      localStorageOrNull()?.setItem(
        draftKeyV2(userId),
        serializeEnvelope({ data, activeSection: section, draftId: link?.id ?? null, serverVersion: link?.version ?? null, pending })
      );
    } catch {
      // Full or blocked storage: the builder keeps working, and the account copy still saves.
    }
  };

  /** Show a saved resume as the account has it. */
  const adopt = (draft) => {
    const data = normaliseResume(draft.data);

    markSynced(data);
    recovered();
    setResume(data);
    setCurrent({ id: draft.id, title: draft.title, version: draft.version });
    setDrafts((list) => withSummary(list, draft));
    setSync({ status: "saved", message: "", currentVersion: null });
  };

  /**
   * Save `{ data?, title? }` to the open resume, or create one when none is
   * open. Callers make sure nothing else is in flight.
   */
  const send = (fields) => {
    const target = currentRef.current;

    const request = (async () => {
      setSync((previous) => (STICKY.has(previous.status) ? previous : { ...previous, status: "saving", message: "" }));

      try {
        if (target) {
          const { data: saved } = await updateDraft(target.id, { ...fields, baseVersion: target.version });

          setDrafts((list) => withSummary(list, { ...saved, id: target.id }));

          if (currentRef.current?.id === target.id) {
            setCurrent({ ...currentRef.current, title: saved.title, version: saved.version });
            if (fields.data !== undefined) markSynced(fields.data);
          }
        } else {
          const { data: created } = await createDraft({ title: lostTitle.current ?? FIRST_TITLE, data: fields.data });

          lostTitle.current = null;
          setCurrent({ id: created.id, title: created.title, version: created.version });
          setDrafts((list) => withSummary(list, created));
          markSynced(fields.data);
        }

        recovered();
        setSync({ status: "saved", message: "", currentVersion: null });
        // Straight away, so a reload in the next half second doesn't see an old version and report a conflict.
        writeLocal();

        return DONE;
      } catch (error) {
        const result = failed(error);
        const { kind } = result.failure;

        if (kind === "retry") backOff();
        if (kind === "refused" && fields.data !== undefined) refused.current = fields.data;

        if (kind === "missing" && target && currentRef.current?.id === target.id) {
          lostTitle.current = target.title;
          setCurrent(null);
        }

        setSync(syncAfter(result.failure));

        return result;
      } finally {
        lastSentAt.current = Date.now();
      }
    })();

    inFlight.current = request;

    return request.finally(() => {
      if (inFlight.current === request) inFlight.current = null;
    });
  };

  /** Wait for any save in flight, then save what's left. False when the changes couldn't be saved. */
  const settle = async () => {
    if (inFlight.current) await inFlight.current;
    if (!readyRef.current) return false;

    const data = latest.current.resume;

    if (data === synced.current || (!currentRef.current && isResumeEmpty(data))) return true;

    return (await send({ data })).ok;
  };

  /** What opens on load: this device's copy, a saved resume, or a new saved resume made from this device's work. */
  const loadSaved = async () => {
    try {
      const { data: list = [], limit: max = 10 } = await listDrafts();

      setDrafts(list);
      setLimit(max);

      const localOf = (data) => ({
        draftId: initial.draft?.draftId ?? null,
        serverVersion: initial.draft?.serverVersion ?? null,
        pending: Boolean(initial.draft?.pending) || data !== initialResume,
        empty: isResumeEmpty(data),
      });

      let data = latest.current.resume;
      let plan = bootPlan({ local: localOf(data), drafts: list });
      let loaded = null;

      if (plan.type === "load") {
        loaded = (await getDraft(plan.id)).data;

        // Typed into while the saved copy loaded: this device's copy is the newer one now.
        if (latest.current.resume !== data) {
          data = latest.current.resume;
          plan = bootPlan({ local: localOf(data), drafts: list });
        }
      }

      const summary = list.find((item) => item.id === plan.id);
      const { pending } = localOf(data);

      if (plan.type === "keep-local") {
        setCurrent({ id: plan.id, title: summary.title, version: plan.version });
        markSynced(pending ? null : data);
        setSync({ status: pending ? "idle" : "saved", message: "", currentVersion: null });
      } else if (plan.type === "conflict") {
        setCurrent({ id: plan.id, title: summary.title, version: initial.draft.serverVersion });
        markSynced(null);
        setSync({ status: "conflict", message: "", currentVersion: plan.currentVersion });
      } else if (plan.type === "load") {
        adopt(loaded);
      } else if (plan.type === "create-from-local") {
        const { data: created } = await createDraft({ title: FIRST_TITLE, data });

        setCurrent({ id: created.id, title: created.title, version: created.version });
        setDrafts((items) => withSummary(items, created));
        markSynced(data);
        setSync({ status: "saved", message: "", currentVersion: null });

        // The account has this work now, so the old builder's copy can go.
        try {
          localStorageOrNull()?.removeItem(draftKeyV1(userId));
        } catch {
          // Nothing to remove when storage is blocked.
        }
      } else {
        setSync({ status: "idle", message: "", currentVersion: null });
      }

      recovered();
      readyRef.current = true;
      setReady(true);
      writeLocal();
    } catch (error) {
      const { failure } = failed(error);

      if (failure.kind === "retry") backOff();

      setSync(syncAfter(failure));
    }
  };

  const boot = useEffectEvent(() => {
    if (readyRef.current || booting.current || unreadable || !userId || Date.now() < blockedUntil.current) return;

    booting.current = true;
    loadSaved().finally(() => {
      booting.current = false;
    });
  });

  /** Save to the account when something changed and nothing stands in the way. */
  const flush = useEffectEvent(() => {
    if (!readyRef.current || unreadable || inFlight.current || sync.status === "conflict") return;
    if (Date.now() < blockedUntil.current || resume === synced.current || resume === refused.current) return;
    if (!currentRef.current && isResumeEmpty(resume)) return;

    send({ data: resume });
  });

  const writeSoon = useEffectEvent(() => writeLocal());

  useEffect(() => {
    latest.current = { resume, activeSection };
  }, [resume, activeSection]);

  useEffect(() => {
    if (skipNextWrite.current) {
      skipNextWrite.current = false;
      return undefined;
    }

    if (unreadable) return undefined;

    const timer = setTimeout(writeSoon, WRITE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [resume, activeSection, current, unreadable]);

  useEffect(() => {
    boot();
  }, [userId, tick]);

  useEffect(() => {
    if (!ready || unreadable || sync.status === "conflict") return undefined;

    const timer = setTimeout(flush, Math.max(WRITE_DELAY_MS, lastSentAt.current + SYNC_INTERVAL_MS - Date.now()));

    return () => clearTimeout(timer);
  }, [resume, ready, unreadable, sync.status, tick]);

  // Back online: try again now instead of waiting out the backoff. Leaving: write the last half second of typing.
  useEffect(() => {
    const onOnline = () => {
      attempt.current = 0;
      blockedUntil.current = 0;
      setTick((value) => value + 1);
    };

    const onPageHide = () => writeSoon();

    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  useEffect(() => () => timers.forEach((timer) => clearTimeout(timer)), [timers]);

  const openDraft = async (id) => {
    if (id === currentRef.current?.id) return DONE;
    if (!(await settle())) return NOT_SAVED_YET;

    try {
      adopt((await getDraft(id)).data);
      setActiveSection("contact");
      return DONE;
    } catch (error) {
      return failed(error);
    }
  };

  /** A blank resume that keeps the open one's template and layout. */
  const createResume = async () => {
    if (!(await settle())) return NOT_SAVED_YET;

    try {
      adopt((await createDraft({ title: NEW_TITLE, data: { settings: latest.current.resume.settings } })).data);
      setActiveSection("contact");
      return DONE;
    } catch (error) {
      return failed(error);
    }
  };

  const duplicateResume = async () => {
    if (!(await settle())) return NOT_SAVED_YET;
    if (!currentRef.current) return NOT_SAVED_YET;

    try {
      adopt((await duplicateDraft(currentRef.current.id)).data);
      return DONE;
    } catch (error) {
      return failed(error);
    }
  };

  const renameResume = async (title) => {
    if (inFlight.current) await inFlight.current;
    if (!currentRef.current) return NOT_SAVED_YET;

    const result = await send({ title });

    return result.ok ? DONE : result;
  };

  /** Delete the open resume, then open the most recently edited one left, or a blank page. */
  const deleteResume = async () => {
    if (inFlight.current) await inFlight.current;

    const target = currentRef.current;

    if (!target) return NOT_SAVED_YET;

    try {
      await deleteDraft(target.id);
    } catch (error) {
      const result = failed(error);

      // Already deleted somewhere else is as good as deleted here.
      if (result.failure.kind !== "missing") return result;
    }

    const blank = { ...emptyResume(), settings: latest.current.resume.settings };
    const next = drafts.find((item) => item.id !== target.id);

    setDrafts((list) => list.filter((item) => item.id !== target.id));
    setCurrent(null);
    markSynced(blank);
    recovered();
    lostTitle.current = null;
    setResume(blank);
    setActiveSection("contact");
    setSync({ status: "idle", message: "", currentVersion: null });

    if (next) {
      try {
        adopt((await getDraft(next.id)).data);
      } catch {
        // The blank page stays, and the list still offers the rest.
      }
    }

    return DONE;
  };

  /** After a conflict: show the version saved elsewhere instead of this one. */
  const loadLatest = async () => {
    if (inFlight.current) await inFlight.current;

    const target = currentRef.current;

    if (!target) return NOT_SAVED_YET;

    try {
      adopt((await getDraft(target.id)).data);
      return DONE;
    } catch (error) {
      const result = failed(error);

      // Deleted elsewhere: nothing to load, so this version is saved again instead.
      if (result.failure.kind === "missing") {
        lostTitle.current = target.title;
        setCurrent(null);
        markSynced(null);
        setSync({ status: "idle", message: "", currentVersion: null });
      }

      return result;
    }
  };

  /** After a conflict: save this version over the one saved elsewhere. */
  const keepMine = async () => {
    const target = currentRef.current;

    if (!target) return NOT_SAVED_YET;

    let version = sync.currentVersion;

    if (!Number.isInteger(version)) {
      try {
        version = (await getDraft(target.id)).data.version;
      } catch (error) {
        return failed(error);
      }
    }

    setCurrent({ ...target, version });
    markSynced(null);
    recovered();
    setSync({ status: "idle", message: "", currentVersion: null });

    return DONE;
  };

  /** Save `change(resume)` as a new resume called `title`, and open it. The open resume keeps its content. */
  const saveAsCopy = async (change, title) => {
    if (!(await settle())) return NOT_SAVED_YET;

    try {
      adopt((await createDraft({ title, data: change(latest.current.resume) })).data);
      return DONE;
    } catch (error) {
      return failed(error);
    }
  };

  const retry = () => {
    recovered();
    setTick((value) => value + 1);
  };

  /** The list again, for resumes saved on another device since loading. */
  const refresh = async () => {
    try {
      const { data: list = [], limit: max = 10 } = await listDrafts();

      setDrafts(list);
      setLimit(max);
    } catch {
      // The list already shown stays.
    }
  };

  /** Empty the resume but keep its template and layout; the change saves like any other. */
  const clearDraft = () => {
    setResume((value) => ({ ...emptyResume(), settings: value.settings }));
    setActiveSection("contact");
  };

  return {
    resume,
    setResume,
    activeSection,
    setActiveSection,
    clearDraft,
    source: initial.source,
    unreadable,
    saved: {
      ready,
      current,
      drafts,
      limit,
      status: saveStatus({
        unreadable,
        sync: sync.status,
        hasCurrent: Boolean(current),
        empty: isResumeEmpty(resume),
        dirty: resume !== syncedResume,
      }),
      message: sync.message,
      openDraft,
      createResume,
      duplicateResume,
      renameResume,
      deleteResume,
      loadLatest,
      keepMine,
      saveAsCopy,
      retry,
      refresh,
    },
  };
};
