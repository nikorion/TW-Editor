const trigger = "@type:";
const PREFIX = "$:/language/Docs/Types/";

export default {
  name: "Types",
  type: "type",
  trigger: () => trigger,
  completions: (widget) => {
    const current = $tw.wiki.getTiddler(widget.editTitle)?.fields.type || "text/vnd.tiddlywiki";
    return $tw.wiki
      .filterTiddlers(`[all[tiddlers+shadows]removeprefix[${PREFIX}]]`)
      .filter((type) => type !== current)
      .map((type) => ({
        label: trigger + type,
        displayLabel: type,
        // The name of the type, in the language of the wiki
        detail: $tw.wiki.getTiddler(PREFIX + type)?.fields.description,
        type: "type",
        boost: /^text\/(markdown|vnd\.tiddlywiki)$/.test(type) ? 1 : 0,
        apply: (view, _, from, to) => {
          view.dispatch({ changes: { from, to, insert: "" } });
          $tw.wiki.setText(widget.editTitle, "type", undefined, type);
        },
      }));
  },
};
