const trigger = "#";

export default {
  name: "Tags",
  type: "constant",
  trigger: () => trigger,
  completions: (widget) => {
    const tagsOf = () => $tw.wiki.getTiddler(widget.editTitle)?.fields.tags || [];
    const present = tagsOf();
    return $tw.wiki
      .filterTiddlers("[all[tags]]")
      .filter((tag) => !present.includes(tag))
      .map((tag) => ({
        label: trigger + tag,
        displayLabel: tag,
        type: "constant",
        boost: tag.startsWith("$:/") ? 0 : 1,
        apply: (view, _, from, to) => {
          view.dispatch({ changes: { from, to, insert: "" } });
          $tw.wiki.setText(widget.editTitle, "tags", undefined, [...tagsOf(), tag]);
        },
      }));
  },
};
