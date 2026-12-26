import { snippetCompletion } from "@codemirror/autocomplete";

const trigger = "```";
const LANGUAGES = [
  "tiddlywiki",
  "tw-filter",
  "javascript",
  "css",
  "html",
  "json",
  "sh",
  "powershell",
  "mermaid",
];

export default {
  name: "CodeBlocks",
  type: "namespace",
  trigger: () => trigger,
  completions: () =>
    LANGUAGES.map((language, index) =>
      snippetCompletion(`${trigger}${language}\n#{}\n${trigger}`, {
        label: trigger + language,
        displayLabel: language,
        type: "namespace",
        boost: LANGUAGES.length - index,
      }),
    ),
};
