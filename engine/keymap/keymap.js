import {
  acceptCompletion,
  moveCompletionSelection,
  nextSnippetField,
  startCompletion,
} from "@codemirror/autocomplete";
import { underlineSelection } from "../extensions/underlineSelection.js";

import { cursorSyntaxLeft, cursorSyntaxRight } from "@codemirror/commands";

import { notify } from "../config.js";
import { saveDraft, setSaved } from "../saved.js";

const save = (widget) => (view) => {
  if (saveDraft(widget.editTitle, view.state.doc.toString())) {
    notify("saved");
    setSaved(true);
  }
  return true;
};

export const userKeymap = (widget) => {
  const keybinding = [
    {
      key: "Ctrl-s",
      preventDefault: true,
      run: save(widget),
      scope: "editor",
      stopPropagation: true,
    },
    {
      key: "Mod-h",
      preventDefault: true,
      run: underlineSelection,
    },
    {
      key: "Ctrl-alt-r",
      preventDefault: true,
      scope: "editor",
      stopPropagation: true,
      run: cursorSyntaxRight,
    },
    {
      key: "Ctrl-alt-l",
      preventDefault: true,
      scope: "editor",
      stopPropagation: true,
      run: cursorSyntaxLeft,
    },
    {
      key: "Ctrl-i",
      scope: "editor",
      run: acceptCompletion,
    },
    {
      key: "Ctrl-j",
      scope: "editor",
      // preventDefault: true,
      // shift: moveCompletionSelection(true, 'page'),
      run: moveCompletionSelection(true), // placeholder
    },
    {
      key: "Ctrl-k",
      scope: "editor",
      preventDefault: true,
      // shift: moveCompletionSelection(false, 'page'),
      run: moveCompletionSelection(false), // placeholder
    },
    {
      key: "Tab",
      run: acceptCompletion,
      shift: nextSnippetField, // shift tab not work
    },
    // NOTE: need disable your ime `ctrl+space` to toggle method
    {
      key: "Ctrl-Space",
      scope: "editor",
      preventDefault: true,
      run: startCompletion,
    },
  ];
  return keybinding;
};
