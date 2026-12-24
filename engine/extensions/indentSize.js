import { Compartment } from "@codemirror/state";
import { EditorState } from "@codemirror/state";
import conf from "../config.js";

// https://codemirror.net/examples/config/
const indentSizePlugin = () => {
  const indentSizeInstance = new Compartment();
  return indentSizeInstance.of(EditorState.tabSize.of(conf.indentSize()));
};

export default indentSizePlugin;
