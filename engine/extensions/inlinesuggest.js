import { inlineSuggestion } from "./inlineSuggestion/index.js";

import { completionStatus, selectedCompletion } from "@codemirror/autocomplete";
import conf from "../config.js";

// @WIP
// @see-also: https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/ui/components/text_editor/config.ts#L370
// TODO: inline suggestion is conflict for autocompletion
export default function inlineSuggestionExt(self) {
  // TODO: how to refresh
  // status wrong
  const fetchSuggestion = () => {
    const state = self.editor.state;
    const status = completionStatus(state) === "active";
    if (!status) {
      return;
    }

    const cursorPos = state.selection.main.head;
    const doc = state.doc;

    let wordStart = cursorPos;

    while (
      wordStart > 0 &&
      /[^\s]/.test(doc.sliceString(wordStart - 1, wordStart)) // [^\s]: any character but a space
    ) {
      wordStart--;
    }

    // The last word before the cursor
    let lastWord = doc.sliceString(wordStart, cursorPos);

    if (lastWord.length < conf.minLength() || wordStart === cursorPos) {
      return;
    }

    // @NOTE: without show completion, there is no list to read
    if (status) {
      const completion = selectedCompletion(state);
      if (
        completion?.label?.toString().startsWith(lastWord) ||
        completion?.displayLabel?.toString().startsWith(lastWord)
      ) {
        return (
          completion?.label.slice(lastWord.length) ||
          completion?.displayLabel?.slice(lastWord.length)
        );
      } else {
        return " " + (completion?.label || completion?.displayLabel);
      }
    }
    return "";
  };

  if (conf.inlineSuggestion()) {
    self.cme.push(
      inlineSuggestion({
        fetchFn: fetchSuggestion,
        delay: 100,
      }),
    );
  }
}
