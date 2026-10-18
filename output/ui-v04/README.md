# UI v0.4 source assets

Actual game captures: [title](title-preview.png), [mobile title](title-mobile-preview.png), [HUD](hud-preview.png), [inventory](inventory-preview.png), [hit reaction](hit-preview.png). Browser evidence: [UI/movement/flow](browser-results.json), [title sprite pixel changes](title-motion-results.json).

Built-in `image_gen` produced the transparent raster logo, menu-state atlas and smoke/bird frame atlas. Reference: the existing `assets/title-background.png`. Exact requests: [logo](logo.prompt.txt), [buttons](buttons.prompt.txt), [motion](motion.prompt.txt).

`*-source.png` retain the generated originals. `tools/pack-ui.cjs` only crops transparent margins and packs isolated sprites; it does not repaint them. Runtime output: `assets/ui/title-logo.png`, `menu-buttons.png`, `title-effects.png`, with dimensions in `assets/ui/art.json`.

`assets/ui/icons.svg`, `panel.svg`, `note.svg` and `action.svg` are hand-authored, editable vector sources. In-game variable text remains selectable, accessible HTML text. The original opening cinematic and eyelid timing are preserved.
