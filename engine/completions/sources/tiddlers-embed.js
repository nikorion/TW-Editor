import { getAllTiddlers } from "./tiddlers.js";

const type = "interface";
const delimiter = "{{";

export default {
  name: "Transclusions",
  type,
  trigger: () => delimiter,
  completions: () => getAllTiddlers(delimiter, "}}"),
};
