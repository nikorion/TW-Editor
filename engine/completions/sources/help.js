import { startCompletion } from "@codemirror/autocomplete";
import { lingo } from "../../lingo.js";
import { sources } from "./index.js";

const trigger = "@help:";

const source = {
  name: "Help",
  type: "keyword",
  trigger: () => trigger,
  completions: () =>
    sources
      .filter((item) => item !== source)
      .map((item) => {
        const name = lingo(`Completion/${item.name}/Name`);
        return {
          label: trigger + name,
          displayLabel: name,
          detail: item.trigger(),
          info: lingo(`Completion/${item.name}/Hint`),
          type: item.type,
          apply: (view, _, from, to) => {
            view.dispatch({ changes: { from, to, insert: item.trigger() } });
            startCompletion(view);
          },
        };
      }),
};

export default source;
