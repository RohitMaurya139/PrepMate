import { useRef, useState } from "react";
import { importBuilderProfile } from "../../apis/builder.api";
import { errorMessage } from "../../utils/axios";

const IDLE = { status: "idle", message: "", code: null };

/**
 * "Import resume": the uploaded resume as structured entries, from the resume
 * service. `onImported(profile)` receives the result.
 *
 * Cancelling only stops waiting. The server still finishes and caches the
 * extraction, so trying again later answers quickly and costs nothing.
 */
export const useProfileImport = (onImported) => {
  const [state, setState] = useState(IDLE);
  const pending = useRef(null);

  const start = async () => {
    pending.current?.abort();

    const controller = new AbortController();

    pending.current = controller;
    setState({ status: "loading", message: "", code: null });

    try {
      const { data } = await importBuilderProfile({ signal: controller.signal });

      if (controller.signal.aborted) return;

      setState(IDLE);
      onImported(data);
    } catch (error) {
      if (controller.signal.aborted) return;

      setState({
        status: "error",
        message: errorMessage(error, "Your resume couldn't be imported. Please try again."),
        code: error?.response?.data?.code ?? null,
      });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  };

  const cancel = () => {
    pending.current?.abort();
    pending.current = null;
    setState(IDLE);
  };

  const dismiss = () => setState(IDLE);

  return { ...state, start, cancel, dismiss };
};
