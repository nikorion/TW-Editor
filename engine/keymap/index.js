import { keymap } from "@codemirror/view";
import { historyKeymap } from "@codemirror/commands";
import { closeBracketsKeymap } from "@codemirror/autocomplete";
import { searchKeymap } from "@codemirror/search";
import { foldKeymap } from "@codemirror/language";
import { completionKeymap } from "@codemirror/autocomplete";
import { userKeymap } from "./keymap.js";

export const cmkeymaps = (widget) => {
  return keymap.of([
    ...closeBracketsKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    ...completionKeymap,
    ...userKeymap(widget),
  ]);
};
