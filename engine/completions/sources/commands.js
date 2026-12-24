import { configPrefix, notify, toggleFullscreen } from "../../config.js";
import conf from "../../config.js";
import { lingo } from "../../lingo.js";

const trigger = "@cmd:";
const REPOSITORY = "https://github.com/nikorion/TW-Editor";

const newTiddler = (widget, title) =>
  widget.dispatchEvent({
    type: "tm-new-tiddler",
    paramObject: { title: $tw.wiki.generateNewTitle(title) },
  });
const openPage = (url) =>
  $tw.rootWidget.dispatchEvent({ type: "tm-open-external-window", param: url });

// Their names are Commands/<key> in src/editor/language
const commands = {
  Settings: () => $tw.modal.display("$:/plugins/nikorion/editor/settings"),
  Fullscreen: toggleFullscreen,
  WikiFullscreen: () => $tw.rootWidget.dispatchEvent({ type: "tm-full-screen" }),
  Vim: () =>
    $tw.wiki.setText(
      configPrefix + "keymap",
      "text",
      undefined,
      conf.keymap() === "vim" ? "standard" : "vim",
    ),
  Copy: (widget) => {
    navigator.clipboard
      .writeText($tw.wiki.getTiddlerText(widget.editTitle) || "")
      .then(() => notify("copied"));
  },
  NewSnippet: (widget) => newTiddler(widget, "$:/snippets/new"),
  NewTemplate: (widget) => newTiddler(widget, "$:/templates/new"),
  Source: () => openPage(REPOSITORY),
  Issue: () => openPage(REPOSITORY + "/issues/new"),
};

export default {
  name: "Commands",
  type: "keyword",
  trigger: () => trigger,
  completions: (widget) =>
    Object.entries(commands).map(([key, run]) => {
      const name = lingo("Commands/" + key);
      return {
        label: trigger + name,
        displayLabel: name,
        type: "keyword",
        apply: (view, _, from, to) => {
          view.dispatch({ changes: { from, to, insert: "" } });
          run(widget);
        },
      };
    }),
};
