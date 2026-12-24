import conf from "../config.js";
import { showMinimap } from "@oeyoews/codemirror-minimap";

export function miniMapExt(cme) {
  const miniMapNode = (v) => {
    const dom = document.createElement("div");
    dom.style.cssText = "background-color: transparent !important;";
    return { dom };
  };

  if (conf.minimap()) {
    cme.push(
      showMinimap.compute(["doc"], (state) => {
        return {
          create: miniMapNode,
          showOverlay: "mouse-over",
          autohide: conf.minimapAutoHide(),
        };
      }),
    );
  }
}
