import { snippetCompletion } from "@codemirror/autocomplete";

const trigger = "<$";

export default {
  name: "Widgets",
  type: "class",
  trigger: () => trigger,
  completions: () =>
    Object.values($tw.modules.titles)
      .filter(({ moduleType, exports }) => moduleType === "widget" && exports)
      // One module can define several widgets
      .flatMap(({ exports }) => Object.keys(exports))
      .filter((name, index, names) => names.indexOf(name) === index)
      .map((name) =>
        snippetCompletion(`<$${name} #{0}/>#{1}`, {
          label: trigger + name,
          displayLabel: name,
          type: "class",
        }),
      ),
};
