import { lingo } from "../../lingo.js";

const trigger = "@t";
const TAG = "$:/tags/TextEditor/Templates";
const FILTER = `[all[shadows+tiddlers]tag[${TAG}]] [all[tiddlers]prefix[$:/templates/]] -[is[draft]]`;

// Fields that say what the tiddler is, not what it contains
const OWN = ["title", "draft.title", "draft.of", "created", "creator", "modified", "modifier"];
const OWN_ONLY = [...OWN, "bag", "revision", "text"];

const without = (fields, names) =>
  Object.fromEntries(Object.entries(fields).filter(([name]) => !names.includes(name)));

// The fields of the template, then its text as it will be shown
function preview(title) {
  const { fields } = $tw.wiki.getTiddler(title);
  const node = document.createElement("div");
  node.className = "cm-image-preview";
  const table = node.appendChild(document.createElement("table"));
  for (const name of Object.keys(without(fields, OWN_ONLY))) {
    const row = table.insertRow();
    row.insertCell().textContent = name;
    row.insertCell().textContent = $tw.wiki.getTiddler(title).getFieldString(name);
  }
  const text = node.appendChild(document.createElement("div"));
  text.innerHTML = $tw.wiki.renderTiddler("text/html", title);
  return node;
}

export default {
  name: "Templates",
  type: "interface",
  trigger: () => trigger,
  completions: (widget) => {
    const titles = $tw.wiki.filterTiddlers(FILTER);
    if (!titles.length) {
      const name = lingo("Completion/NoTemplate");
      return [
        {
          label: trigger + name,
          displayLabel: name,
          type: "interface",
          apply: (view, _, from, to) => {
            view.dispatch({ changes: { from, to, insert: "" } });
            widget.dispatchEvent({
              type: "tm-new-tiddler",
              paramObject: { title: "$:/templates/new" },
            });
          },
        },
      ];
    }
    return titles.map((title) => ({
      label: trigger + title,
      displayLabel: title.split("/").pop(),
      type: "interface",
      info: () => preview(title),
      // The fields and the text of the template take the place of those of the tiddler
      apply: (view) => {
        const template = $tw.wiki.getTiddler(title).fields;
        const draft = $tw.wiki.getTiddler(widget.editTitle).fields;
        const own = Object.fromEntries(
          Object.entries(draft).filter(([name]) => OWN.includes(name)),
        );
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: template.text || "" },
        });
        $tw.wiki.addTiddler(
          new $tw.Tiddler({ text: template.text || "" }, without(template, OWN_ONLY), own, {
            // The tag that makes a template stays with it
            tags: (template.tags || []).filter((tag) => tag !== TAG),
          }),
        );
      },
    }));
  },
};
