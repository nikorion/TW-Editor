import { snippetCompletion } from "@codemirror/autocomplete";
import { lingo } from "../../lingo.js";

const trigger = "<<";

export default {
  name: "Macros",
  type: "function",
  trigger: () => trigger,
  // The JavaScript macros. The first parameter is written, the others are listed beside
  completions: () =>
    Object.values($tw.macros).map(({ name, params }) =>
      snippetCompletion(params.length ? `<<${name} ${params[0].name}:"#{}">>` : `<<${name}>>#{}`, {
        label: trigger + name,
        displayLabel: name,
        type: "function",
        info: params.map((param) => param.name).join(", ") || lingo("Completion/NoParameters"),
      }),
    ),
};
