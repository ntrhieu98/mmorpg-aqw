# Painted art on the AQW-like cutout body

Supersedes ADR 0002. Heroes, items, monsters and maps are painted like the "B" pictures in `aqw-rea-painted/` (three-step shading, warm light, rim light, flowing cloth), while proportions, stance, gear swapping and HUD layout stay close to aq.com. After the inked-vector draft was built, the owner chose the painted look instead. The far arm and leg are painted in full colour, not as the black silhouette the original uses. Designs stay original (ADR 0001).

## Considered Options

- **Inked vector** (ADR 0002): easiest to cut and recolour, but not the look the owner wants.
- **Cut one finished picture into layers**, by hand or with a layer-splitting model: rejected, because areas hidden behind other parts are missing and show as holes when the hero moves.
- **Hire an artist on the same template**: the fallback if the trial parts do not join well.

## Consequences

Muse paints every part of an item on one fixed sheet drawn from the game's skeleton and base pose (`docs/hero-art/MUSE_PROMPT.md`), and the pipeline cuts it. Nano Banana 3 with one guide per part was tried first and dropped, because it needed too much work by hand. The vector parts remain as placeholders in `/preview`. Painted parts need a recolour mask made from their colours, so each item keeps one clear colour for its main surface, trim and accents. A second armor and a different weapon must fit the sheet before the base is locked. The use of generated pictures must be declared where a store asks for it.
