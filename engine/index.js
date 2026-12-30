import { EditorState, EditorSelection, Transaction } from "@codemirror/state";
import { openSearchPanel, closeSearchPanel } from "@codemirror/search";
import { Vim, getCM } from "@replit/codemirror-vim";

import { SimpleEngine } from "$:/core/modules/editor/engines/simple.js";
import conf from "./config.js";
import { completionStatus } from "@codemirror/autocomplete";
import { undo, redo } from "@codemirror/commands";

import { EditorView } from "@codemirror/view";

import handleLanguageMode from "./mode.js";
import { miniMapExt as setMinMapExt } from "./extensions/miniMapExt.js";
import setExtensions from "./extensions/index.js";

import inlineSuggestionExt from "./extensions/inlinesuggest.js";
import { cme } from "./extensions/basic.js";
import { addOns } from "./extensions/addOns.js";
import { warmUpAudio } from "./utils/sound.js";

class EditorEngine {
  domNode;
  parentNode;
  nextSibling;

  widget;
  /** extensions */
  cme = [];
  editor;
  state;
  dragCancel = false;

  /** Type of the tiddler: the widget builds the editor again when it changes */
  type;

  constructor(options = {}) {
    this.type = options.type;
    this.widget = options.widget;
    this.parentNode = options.parentNode;
    this.nextSibling = options.nextSibling;

    this.domNode = this.widget.document.createElement("div");
    this.domNode.style.overflow = "auto";

    this.parentNode.insertBefore(this.domNode, this.nextSibling);
    this.widget.domNodes.push(this.domNode);

    this.domNode.className = this.widget.editClass ? this.widget.editClass : "";
    this.domNode.style.display = "inline-block";

    // Add the extensions
    this.cme = cme(this);
    // Set the language
    handleLanguageMode(options.type, this.cme, this.widget, this);
    // Add the set of extensions
    setExtensions(this.cme, this.widget, this.editor);

    // Minimap
    setMinMapExt(this.cme);
    inlineSuggestionExt(this);

    // What other plugins add
    this.addOns = addOns(this.widget);
    this.cme.push(this.addOns.extensions);

    // Create the state
    const shown = this.addOns.read(options.value || "");
    this.state = EditorState.create({
      doc: shown.text,
      extensions: this.cme,
    }).update({ effects: shown.effects, annotations: Transaction.addToHistory.of(false) }).state;
    this.editor = new EditorView({
      parent: this.domNode,
      state: this.state,
    });

    // Keep the instance on the DOM element
    this.domNode.cm6 = this.editor;

    const unlockAudio = () => warmUpAudio();
    this.editor.contentDOM.addEventListener("pointerdown", unlockAudio, {
      once: true,
    });
    this.editor.contentDOM.addEventListener("keydown", unlockAudio, {
      once: true,
    });

    // @see https://github.com/replit/codemirror-vim/issues/6
    if (conf.keymap() === "vim" && conf.insertModeFirst() && !options.value) {
      let editor = getCM(this.editor);
      Vim.exitInsertMode(editor);
      Vim.handleKey(editor, "i");
    }
  }

  handleDropEvent(event, view) {
    if (!this.widget.isFileDropEnabled) {
      event.stopPropagation();
      return false;
    }
    if ($tw.utils.dragEventContainsFiles(event) || event.dataTransfer?.files.length) {
      const dropCursorPos = view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
      view.dispatch({
        selection: { anchor: dropCursorPos, head: dropCursorPos },
      });
      event.preventDefault();
      return true;
    }
    return false;
  }

  handleKeydownEvent(e, view) {
    if ($tw.keyboardManager.handleKeydownEvent(e, { onlyPriority: true })) {
      this.dragCancel = false;
      return true;
    }
    if (
      e.key === "Escape" &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey &&
      !e.metaKey &&
      completionStatus(this.editor.state) === "active"
    ) {
      e.stopPropagation();
      return false;
    }

    // NOTE: snippets use `ctrl-s`, now it is disabled; ctrl-n still cannot be blocked
    if (e.ctrlKey && e.key === "s") {
      e.stopPropagation();
      return false;
    }

    let widget = this.widget;
    const keyboardWidgets = [];
    while (widget) {
      if (widget.parseTreeNode.type === "keyboard") {
        keyboardWidgets.push(widget);
      }
      widget = widget.parentWidget;
    }
    if (keyboardWidgets.length > 0) {
      let handled = undefined;
      for (let i = 0; i < keyboardWidgets.length; i++) {
        const keyboardWidget = keyboardWidgets[i];
        const keyInfoArray = keyboardWidget.keyInfoArray;
        if ($tw.keyboardManager.checkKeyDescriptors(e, keyInfoArray)) {
          if (
            this.dragCancel &&
            $tw.keyboardManager.getPrintableShortcuts(keyInfoArray).indexOf("Escape") !== -1
          ) {
            handled = false;
          } else {
            handled = true;
          }
        }
      }
      if (handled) {
        this.dragCancel = false;
        return true;
      } else if (handled === false) {
        e.stopPropagation();
        this.dragCancel = false;
        return true;
      }
    }
    this.dragCancel = false;
    return this.widget.handleKeydownEvent.call(this.widget, e);
  }

  /** @description Set the text of the engine if it doesn't currently have focus */
  setText(text) {
    if (!this.editor.hasFocus) {
      this.updateDomNodeText(text);
    }
  }

  /** @description Update the DomNode with the new text. The cursors stay where they are, or move to
      the end of a text that has become shorter: CodeMirror refuses a selection outside the document */
  updateDomNodeText(text) {
    const { state } = this.editor;
    const { ranges, mainIndex } = state.selection;
    // Its length can differ from that of the string: a CRLF counts as one character
    const shown = this.addOns.read(text || "");
    const insert = state.toText(shown.text);
    const clamp = (pos) => Math.min(pos, insert.length);
    this.editor.dispatch({
      changes: { from: 0, to: state.doc.length, insert },
      effects: shown.effects,
      selection: EditorSelection.create(
        ranges.map(({ anchor, head }) => EditorSelection.range(clamp(anchor), clamp(head))),
        mainIndex,
      ),
    });
  }

  /** @description Get the text of the engine, as the tiddler holds it */
  getText() {
    return this.addOns.write(this.editor.state);
  }

  /** @description Fix the height of textarea to fit content. The other text operations, such as those of the editor toolbar, need the methods of the prototype */
  fixHeight() {
    this.editor.requestMeasure();
  }

  /** @description Dispose of the CodeMirror instance. Without it the view outlives its widget: its plugins keep listening to the wiki and the document, and update a view that is no longer on the page */
  destroy() {
    this.editor.destroy();
  }

  /* Focus the engine node */
  focus() {
    this.editor.focus();
  }

  /** Place of the main selection in the list of operations */
  mainSelection() {
    return this.editor.state.selection.mainIndex;
  }

  /** Where the cursors are, and whether the editor has the focus: to put them back in another one */
  getCursor() {
    return { selection: this.editor.state.selection, focused: this.editor.hasFocus };
  }

  setCursor({ selection, focused }) {
    if (selection.ranges.every((range) => range.to <= this.editor.state.doc.length))
      this.editor.dispatch({ selection });
    if (focused) this.editor.focus();
  }

  /** One operation for each selection: the widget gives them one by one to the core's handlers */
  createTextOperation() {
    const { state } = this.editor;
    const text = state.doc.toString();
    return state.selection.ranges.map(({ from, to }) => ({
      text,
      selStart: from,
      selEnd: to,
      selection: text.slice(from, to),
      cutStart: null,
      cutEnd: null,
      replacement: null,
      newSelStart: null,
      newSelEnd: null,
    }));
  }

  /** Applies them. A handler that replaces nothing (save-selection) leaves the text and the
      selection alone, as in the engines of the core */
  executeTextOperation(operations) {
    const { state } = this.editor;
    if (operations.some((operation) => operation.replacement !== null)) {
      const { ranges } = state.selection;
      // Two cursors on one line both want to change that line: it changes once
      let changedTo = -1;
      this.editor.dispatch(
        state.changeByRange((range) => {
          const operation = operations[ranges.indexOf(range)];
          if (!operation || operation.replacement === null || operation.cutStart < changedTo)
            return { range };
          changedTo = Math.max(operation.cutEnd, operation.cutStart + 1);
          return {
            changes: {
              from: operation.cutStart,
              to: operation.cutEnd,
              insert: operation.replacement,
            },
            range: EditorSelection.range(operation.newSelStart, operation.newSelEnd),
          };
        }),
        { scrollIntoView: true },
      );
    }
    this.editor.focus();
    return this.getText();
  }

  /** The operations of the toolbar that only this editor knows; true if it ran one */
  runCommand(name) {
    if (name === "undo") undo(this.editor);
    else if (name === "redo") redo(this.editor);
    else if (name === "search") closeSearchPanel(this.editor) || openSearchPanel(this.editor);
    else return false;
    if (name !== "search") this.editor.focus();
    return true;
  }
}

// Outside a browser (a page rendered by Node.js), the plain editor of the core
const Engine = $tw.browser ? EditorEngine : SimpleEngine;
export { Engine as EditorEngine };
