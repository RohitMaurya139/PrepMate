import { useCallback, useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import {
    addResumeToLibrary,
    analyseLibraryResume,
    deleteLibraryResume,
    listResumes,
    setDefaultResume,
} from '../../apis/resume.api'
import { setResume } from '../../redux/resumeSlice'

/**
 * The resume library for one page: the list, plus actions that keep the
 * default resume in Redux in step, because interviews, roadmaps and the
 * builder import read the default from there.
 */
export function useResumeLibrary() {
    const dispatch = useDispatch()
    const [items, setItems] = useState([])
    const [loaded, setLoaded] = useState(false)
    const [loadError, setLoadError] = useState(null)

    // State is only set inside the promise callbacks: setting it synchronously
    // in an effect body fails react-hooks/set-state-in-effect.
    useEffect(() => {
        let cancelled = false

        listResumes()
            .then((response) => {
                if (cancelled) return
                setItems(response?.data ?? [])
                setLoaded(true)
            })
            .catch((error) => {
                if (cancelled) return
                setLoadError(error)
                setLoaded(true)
            })

        return () => { cancelled = true }
    }, [])

    /** Fetch the list again. Rejects if that fails, and keeps the error for the page to show. */
    const reload = useCallback(async () => {
        try {
            const response = await listResumes()
            const next = response?.data ?? []
            setItems(next)
            setLoadError(null)
            return next
        } catch (error) {
            setLoadError(error)
            throw error
        }
    }, [])

    // Once an action has succeeded, a failed refresh must not read as a failed action.
    const refresh = useCallback(() => reload().catch(() => null), [reload])

    /** Free upload without analysis. Resolves to the library entry, the existing one when the text is already there. */
    const add = useCallback(async (file) => {
        const response = await addResumeToLibrary(file)
        await refresh()
        return response?.data ?? null
    }, [refresh])

    /**
     * Score a resume that was only added: paid, or free when this text was
     * already scored for that role. Resolves to the whole response, so the
     * caller can apply the new balance.
     */
    const analyse = useCallback(async (id, options) => {
        const response = await analyseLibraryResume(id, options)
        if (response?.data?.isDefault) dispatch(setResume(response.data))
        await refresh()
        return response
    }, [dispatch, refresh])

    const makeDefault = useCallback(async (id) => {
        const response = await setDefaultResume(id)
        dispatch(setResume(response?.data ?? null))
        await refresh()
    }, [dispatch, refresh])

    const remove = useCallback(async (id) => {
        const response = await deleteLibraryResume(id)
        dispatch(setResume(response?.data?.defaultResume ?? null))
        await refresh()
    }, [dispatch, refresh])

    return { items, loaded, loadError, reload, add, analyse, makeDefault, remove }
}
