import conf from "../../config.js";
import { renderTid } from "../../utils/renderTiddler.js";

const type = "text";
const delimiter = "[[";

export function getAllTiddlers(delimiter, endDelimiter) {
  const systemFilter =
    "[all[tiddlers+shadows]!has[draft.of]!prefix[$:/status]!prefix[$:/temp]!prefix[$:/state]!tag[$:/tags/TextEditor/Snippet]!prefix[$:/language]!prefix[$:/config/Server/]]";
  const filter = conf.systemTiddlerCompletion() ? systemFilter : "[!is[system]!has[draft.of]]";
  const allTiddlers = $tw.wiki.filterTiddlers(filter);

  return allTiddlers.map((title) => ({
    label: delimiter + title,
    displayLabel: title.length > 35 ? title.slice(0, 35) + " …" : title,
    type,
    boost: title.startsWith("$") ? 0 : 1,
    // NOTE: TypeError: Cannot set property parentNode of #<Node> which has only a getter: some widgets use the fakedom api of $tw, which causes this error.
    info: () => renderTid(title),
    // TODO: complete the right brackets, if right brackets not exist
    apply: (view, completion, from, to) => {
      const doc = view.state.doc;
      let cursorEndPosition = from + (title + delimiter).length;
      const cursorPos = view.state.selection.main.head;
      if (doc.sliceString(cursorPos, cursorPos + 2) === endDelimiter) {
        cursorEndPosition = cursorEndPosition += 2;
      }
      view.dispatch({
        changes: { from, to, insert: delimiter + title },
        selection: { anchor: cursorEndPosition, head: cursorEndPosition },
      });
    },
  }));
}

export default {
  name: "Links",
  type,
  trigger: () => delimiter,
  completions: () => getAllTiddlers(delimiter, "]]"),
};
