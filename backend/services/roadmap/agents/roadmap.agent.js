import llm from "../configs/llm.js";
import roadmapPrompt from "../configs/roadmap.prompt.js";
import { buildRoadmapMessage } from "../configs/roadmap-input.js";
import { normaliseRoadmap } from "../configs/roadmap-normalise.js";

/** Fewer modules than this is not a roadmap worth charging for. */
const MIN_MODULES = 3;

const roadmapAgent = async (state) => {
  const roadmap = await llm.invokeJson(
    [
      { role: "system", content: roadmapPrompt },
      { role: "user", content: buildRoadmapMessage(state) },
    ],
    {
      label: "roadmap generation",
      // The resource lookups and link checks that follow need the rest of the
      // gateway's 120s.
      deadlineMs: 70_000,
      parse: (parsed) => {
        const normalised = normaliseRoadmap(parsed, state);

        if (normalised.modules.length < MIN_MODULES) {
          throw new Error(`only ${normalised.modules.length} usable modules in the reply`);
        }

        return normalised;
      },
    }
  );

  return { ...state, roadmap };
};

export default roadmapAgent;
