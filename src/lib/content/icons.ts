import AudioLines from "@lucide/svelte/icons/audio-lines";
import CircuitBoard from "@lucide/svelte/icons/circuit-board";
import CodeXml from "@lucide/svelte/icons/code-xml";
import Gamepad2 from "@lucide/svelte/icons/gamepad-2";
import Globe from "@lucide/svelte/icons/globe";
import ListMusic from "@lucide/svelte/icons/list-music";
import Piano from "@lucide/svelte/icons/piano";

/** The icons a project can pick in the CMS. Add one here to offer it there. */
export const PROJECT_ICONS = {
  "audio-lines": AudioLines,
  "circuit-board": CircuitBoard,
  "code-xml": CodeXml,
  "gamepad-2": Gamepad2,
  globe: Globe,
  "list-music": ListMusic,
  piano: Piano,
} as const;
export type ProjectIconName = keyof typeof PROJECT_ICONS;
