import { hoverTooltip, EditorView } from "@codemirror/view";

// Preview of the tiddler of [[xxx]]
// https://codepen.io/okikio/pen/NWjzyRG?editors=0010
export const wordHover = hoverTooltip(
  (view, pos, side) => {
    let { from, to, text } = view.state.doc.lineAt(pos);
    let start = pos;
    let end = pos;

    while (start > from && text[start - from - 1] !== "[") {
      start--;
    }

    while (end < to && text[end - from] !== "]") {
      end++;
    }

    if (
      text[start - from - 3] === "[" ||
      text[start - from - 3] === "{" ||
      text[start - from - 2] !== "[" ||
      text[end - from + 1] !== "]" ||
      text[end - from + 2] === "]"
    ) {
      return null;
    }

    const title = text.slice(start - from, end - from);

    if (!$tw.wiki.getTiddlerText(title)) return null;

    let dom = document.createElement("div");
    dom.className = "cm-link-preview";
    try {
      if (!$tw.wiki.getTiddlerText(title)) {
        dom.textContent = "Nothing ...";
      } else {
        const innerHTML = $tw.wiki.renderTiddler("text/html", title);
        dom.innerHTML = innerHTML;
      }
      dom.addEventListener("pointermove", (e) => {
        let setCursor = false;
        if (e.ctrlKey && !setCursor) {
          dom.style.cursor = "pointer";
          setCursor = true;
        } else if (!e.ctrlKey) {
          dom.style.cursor = "text";
          setCursor = false;
        }
      });
      dom.addEventListener("click", (e) => {
        e.preventDefault();
        if (e.ctrlKey) {
          dom.hidden = true; // hide the popup
          new $tw.Story().navigateTiddler(title);
        }
      });
    } catch (e) {
      return null;
    }

    return {
      pos: start,
      end,
      strictSide: true,
      arrow: true,
      above: true,
      create(view) {
        return { dom };
      },
    };
  },
  {
    hideOnChange: true, // 'touch' option seems not work
    hoverTime: 300,
  },
);

const linkpreviewStyle = EditorView.baseTheme({
  ".cm-link-preview": {
    overflow: "auto",
    minWidth: "200px",
    maxWidth: "400px",
    maxHeight: "400px",
    padding: "6px",

    zIndex: "1001 !important", // not work
  },
  ".cm-link-preview:hover": {
    cursor: "pointer",
  },
  ".cm-tooltip": {
    border: "none !important",
    boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.08)",
    borderRadius: "5px",
  },
  ".cm-tooltip-arrow::before": {
    borderTopColor: "transparent !important",
    borderBottomColor: "transparent !important",
  },
});

export const linkHoverPreview = [wordHover, linkpreviewStyle];
