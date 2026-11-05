# Title motion source

The current menu uses `../dead-seoul-menu-v1/full.png`. Superseded logo and menu atlas images, source sheets and old captures were removed.

`motion-source.png` and [motion.prompt.txt](motion.prompt.txt) are retained for the smoke animation. `node tools/pack-ui.cjs` deterministically repacks the original into `assets/ui/title-effects.png`.

`assets/ui/icons.svg`, `panel.svg`, `note.svg` and `action.svg` are the active game interface vectors. The opening cinematic and existing controls/settings dialogs are preserved.
