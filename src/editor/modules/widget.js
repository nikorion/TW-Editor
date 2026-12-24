/*\
title: $:/plugins/nikorion/editor/modules/widget.js
type: application/javascript
module-type: widget

The text editor of the core, with CodeMirror 6 as its engine. $:/config/EditorTypeMappings/ gives it
the types of tiddlers it edits, under the name nk-editor.
\*/

"use strict";

const { editTextWidgetFactory } = require("$:/core/modules/editor/factory.js");
const { EditorEngine } = require("$:/plugins/nikorion/editor/modules/engine.min.js");

const CONFIG_PREFIX = "$:/config/nikorion/editor/";

const EditorWidget = editTextWidgetFactory(EditorEngine, EditorEngine);
const core = Object.assign({}, EditorWidget.prototype);

// The handlers of the core change one selection: each cursor gets its own operation
EditorWidget.prototype.handleEditTextOperationMessage = function (event) {
  if (this.engine.runCommand(event.param)) return;
  const operations = this.engine.createTextOperation();
  const handler = this.editorOperations[event.param];
  if (handler) {
    // These two write the selection into one tiddler: all the selections together for the first,
    // only the main one for the second, which also takes the text away
    if (event.param === "save-selection") {
      const text = operations.map((o) => o.selection).join(" ");
      handler.call(this, event, { text, selStart: 0, selEnd: text.length, selection: text });
    } else if (event.param === "excise") {
      handler.call(this, event, operations[this.engine.mainSelection()]);
    } else {
      operations.forEach((operation) => handler.call(this, event, operation));
    }
  }
  const text = this.engine.executeTextOperation(operations);
  this.engine.fixHeight();
  this.saveChanges(text);
};

// Says whether it took the files, for CodeMirror not to paste them too
EditorWidget.prototype.handlePasteEvent = function (event) {
  core.handlePasteEvent.call(this, event);
  return event.defaultPrevented;
};

// Builds the editor again, with the cursor where it was
EditorWidget.prototype.rebuild = function () {
  const cursor = this.engine.getCursor();
  this.refreshSelf();
  this.engine.setCursor(cursor);
};

EditorWidget.prototype.updateEditor = function (text, type) {
  // Another type is another language
  if (this.engine.type !== undefined && this.engine.type !== type) this.rebuild();
  else core.updateEditor.call(this, text, type);
};

EditorWidget.prototype.refresh = function (changedTiddlers) {
  const changed = Object.keys(changedTiddlers);
  if (
    this.engine.type !== undefined &&
    changed.some((title) => title.startsWith(CONFIG_PREFIX) || title === "$:/language")
  ) {
    this.computeAttributes();
    this.rebuild();
    return true;
  }
  return core.refresh.call(this, changedTiddlers);
};

// The draft is closed, or the editor built again
EditorWidget.prototype.onDestroy = function () {
  if (this.engine && this.engine.destroy) this.engine.destroy();
};

exports["edit-nk-editor"] = EditorWidget;
