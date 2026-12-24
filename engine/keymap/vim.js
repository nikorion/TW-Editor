import { Vim } from "@replit/codemirror-vim";
import conf, { notify } from "../config.js";
import { saveDraft, setSaved } from "../saved.js";

/** The keys and commands added to Vim: jk, H, L, :w and :copy */
export default function setVimKeymap(widget) {
  if (conf.vimJK()) Vim.map("jk", "<Esc>", "insert");
  else Vim.unmap("jk", "insert");
  Vim.map("H", "0", "normal");
  Vim.map("L", "$", "normal");

  const text = () => $tw.wiki.getTiddlerText(widget.editTitle) || "";
  Vim.defineEx("copy", "c", () => {
    navigator.clipboard.writeText(text()).then(() => notify("copied"));
  });
  Vim.defineEx("write", "w", () => {
    if (saveDraft(widget.editTitle, text())) {
      notify("saved");
      setSaved(true);
    }
  });
}
