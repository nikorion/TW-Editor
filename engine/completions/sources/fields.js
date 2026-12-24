const trigger = "@field:";

export default {
  name: "Fields",
  type: "property",
  trigger: () => trigger,
  // Leaves "@field:" with the name of the field: the value typed after it sets it
  completions: () =>
    $tw.wiki.filterTiddlers("[fields[]sort[title]]").map((field) => ({
      label: trigger + field,
      displayLabel: field,
      type: "property",
      apply: `@${field}:`,
    })),
};
