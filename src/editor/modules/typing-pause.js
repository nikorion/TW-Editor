/*\
title: $:/plugins/nikorion/editor/modules/typing-pause.js
type: application/javascript
module-type: startup

The page waits for a pause in the typing before it refreshes, in every text field and not only in this
editor. The core does so for a draft, but refreshes the whole page at each key typed anywhere else, in a
setting or a table for example: slow when many tiddlers are open. The text itself is stored at each key.

It relies on the way of the core: a change is put off, for the time of $:/config/Drafts/TypingTimeout,
when wiki.isVolatileTiddler() says yes for all the tiddlers changed (core/modules/startup/render.js: to
compare at each update of TiddlyWiki). Any other change refreshes at once, and takes the waiting ones along.
\*/

"use strict";

exports.name = "nk-editor-typing-pause";
exports.platforms = ["browser"];
// The listener below has to come after that of the page
exports.after = ["render"];
exports.synchronous = true;

const SETTING = "$:/config/nikorion/editor/typingPause";
// The other types (range, color, date…) are not typed letter by letter
const TYPED = ["text", "url", "email", "tel", "password", "number"];

// A search, or a field with a list of suggestions, shows its results at each key
const isPaused = (widget) =>
  TYPED.includes(widget.editType || "text") &&
  !widget.editFocusPopup &&
  !/\btc-popup-handle\b/.test(widget.getAttribute("class", "")) &&
  widget.wiki.getTiddlerText(SETTING, "").trim() === "yes";

exports.startup = function () {
  const wiki = $tw.wiki;
  const isVolatileTiddler = wiki.isVolatileTiddler;
  if (!isVolatileTiddler) return;

  // Tiddlers in which a field has just stored what is typed
  const typed = new Set();

  // The text editors of the core and of the plugins: edit-bitmap has no getEditInfo
  for (const { prototype } of Object.values($tw.rootWidget.widgetClasses)) {
    if (!Object.hasOwn(prototype, "saveChanges") || !prototype.getEditInfo) continue;
    const saveChanges = prototype.saveChanges;
    prototype.saveChanges = function (text) {
      const count = this.wiki.getChangeCount(this.editTitle);
      saveChanges.call(this, text);
      // Nothing stored, no change to come: it would put off the next one
      if (this.wiki.getChangeCount(this.editTitle) !== count && isPaused(this)) {
        typed.add(this.editTitle);
      }
    };
  }

  wiki.isVolatileTiddler = function (title) {
    return typed.has(title) || isVolatileTiddler.call(this, title);
  };
  wiki.addEventListener("change", () => typed.clear());
};
