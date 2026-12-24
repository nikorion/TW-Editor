import { showPanel } from "@codemirror/view";
import { lingo } from "../lingo.js";
import { isSaved } from "../saved.js";

// A word is a run of letters of any language, with their accents, digits or _
const WORD = /[\p{L}\p{M}\p{N}_]+/gu;

function wordCountPanel(view) {
  const dom = document.createElement("div");
  dom.className = "nk-editor-status";
  const show = () => {
    const text = view.state.doc.toString();
    const count = lingo("WordCount", {
      words: text.match(WORD)?.length ?? 0,
      characters: text.length,
    });
    dom.textContent = isSaved() ? `${count} – ${lingo("Saved")}` : count;
  };
  show();
  return { dom, update: (update) => update.docChanged && show() };
}

export const wordCount = () => showPanel.of(wordCountPanel);
