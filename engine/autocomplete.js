import { autocompletion } from "@codemirror/autocomplete";
import conf from "./config.js";

/** The list of completions, with the settings of the plugin */
export default () =>
  autocompletion({
    aboveCursor: false,
    selectOnOpen: conf.selectOnOpen(),
    icons: conf.autocompleteIcons(),
    closeOnBlur: conf.closeOnBlur(),
    activateOnTyping: conf.activateOnTyping(),
    maxRenderedOptions: conf.maxRenderedOptions(),
    updateSyncTime: 100,
    interactionDelay: 75,
  });
