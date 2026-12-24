import { phrases } from "../lingo.js";
import { setSaved } from "../saved.js";
import autocomplete from "../autocomplete.js";
import { defaultHighlightStyle, syntaxHighlighting, indentOnInput } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { search, highlightSelectionMatches } from "@codemirror/search";

import { history } from "@codemirror/commands";

import { drawSelection, rectangularSelection, crosshairCursor } from "@codemirror/view";

import { indentationMarkers } from "@replit/codemirror-indentation-markers";
import { EditorView, dropCursor, tooltips } from "@codemirror/view";
import indentSizePlugin from "./indentSize.js";
import fontSizeExt from "./fontSizeExt.js";
import { indentUnit } from "@codemirror/language";
import { Prec } from "@codemirror/state";
import conf from "../config.js";
import rainbowBrackets from "./rainbowBrackets.js";
import typingSound from "./typingSound.js";

export function cme(self) {
  let extensions = [
    indentationMarkers({
      thickness: 2,
      hideFirstIndent: false,
      markerType: "codeOnly",
    }),
    dropCursor(),
    indentSizePlugin(),
    fontSizeExt(),
    indentUnit.of(conf.indentType() === "tab" ? "\t" : " ".repeat(conf.indentSize())),
    search({ top: conf.searchPosition() === "top" }),

    Prec.high(
      EditorView.domEventHandlers({
        drop(event, view) {
          self.dragCancel = false;
          return self.handleDropEvent(event, view);
        },
        dragstart(event, view) {
          self.dragCancel = true;
          return false;
        },
        dragenter(event, view) {
          self.dragCancel = true;
          if (
            self.widget.isFileDropEnabled &&
            ($tw.utils.dragEventContainsFiles(event) || event.dataTransfer?.files.length)
          ) {
            event.preventDefault();
            return true;
          }
          return false;
        },
        dragover(event, view) {
          self.dragCancel = true;
          if (
            self.widget.isFileDropEnabled &&
            ($tw.utils.dragEventContainsFiles(event) || event.dataTransfer?.files.length)
          ) {
            event.preventDefault();
            return true;
          }
          return false;
        },
        dragleave(event, view) {
          self.dragCancel = false;
          if (self.widget.isFileDropEnabled) {
            event.preventDefault();
            return true;
          }
          return false;
        },
        dragend(event, view) {
          self.dragCancel = true;

          return false;
        },
        paste(event) {
          if (self.widget.isFileDropEnabled) {
            event.twEditor = true;
            return self.widget.handlePasteEvent.call(self.widget, event);
          } else {
            event.twEditor = true;
          }
          return false;
        },
        keydown(event, view) {
          return self.handleKeydownEvent(event, view);
        },
        focus(event, view) {
          if (self.widget.editCancelPopups) {
            $tw.popup.cancel(0);
          }
          return false;
        },
        blur() {
          return false;
        },
      }),
    ),

    tooltips({
      parent: self.domNode,
    }),
    history(),
    drawSelection({
      cursorBlinkRate: conf.cursorBlinkRate(),
    }),
    EditorState.allowMultipleSelections.of(true),
    EditorState.phrases.of(phrases()),
    indentOnInput(),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    autocomplete(),
    rectangularSelection(),
    crosshairCursor(),
    highlightSelectionMatches(),
    rainbowBrackets(),
    typingSound,
    EditorView.contentAttributes.of({
      tabindex: self.widget.editTabIndex ? self.widget.editTabIndex : "",
    }),
    EditorView.perLineTextDirection.of(true),
    EditorView.updateListener.of((v) => {
      const editor = self.editor; // computed each time: this.cm is not set yet when the extensions are built, so it cannot be read outside of the arrow function

      // NOTE: cm6 seems to have its own debounce, another one has no effect here
      // HACK: empty double braces in markdown make tiddlywiki loop, and the preview freezes the page
      const pos = v.state.selection.main.head;
      // Empty double braces: skip the recursive parse
      if (
        pos >= 2 &&
        v.state.doc.length - pos >= 2 &&
        v.state.sliceDoc(pos - 2, pos) === "{{" &&
        v.state.sliceDoc(pos, pos + 2) === "}}"
      ) {
        return;
      }

      if (v.docChanged) {
        setSaved(false);
        const text = editor.state.doc.toString();
        self.widget.saveChanges(text); // update text with tiddlywiki api
      }
    }),
  ];
  // Line wrapping
  if (conf.lineWrapping()) {
    extensions.push(EditorView.lineWrapping);
  }
  return extensions;
}
