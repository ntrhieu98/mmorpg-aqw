# Painted art on the AQW-like cutout body

Supersedes ADR 0002. Heroes, items, monsters and maps are painted like the "B" pictures in `aqw-rea-painted/` (three-step shading, warm light, rim light, flowing cloth), while proportions, stance, gear swapping and HUD layout stay close to aq.com. After the inked-vector draft was built, the owner chose the painted look instead. The far arm and leg are painted in full colour, not as the black silhouette the original uses. Designs stay original (ADR 0001).

## Considered Options

- **Inked vector** (ADR 0002): easiest to cut and recolour, but not the look the owner wants.
- **Cut one finished picture into layers**, by hand or with a layer-splitting model: rejected, because areas hidden behind other parts are missing and show as holes when the hero moves.
- **Hire an artist on the same template**: the fallback if the trial parts do not join well.

## Consequences

Nano Banana 3 paints one approved master, then each part separately over a guide drawn from the skeleton template (`docs/hero-art/PROMPTS.md`). The vector parts remain as guides and placeholders. Painted parts need a recolour mask made from their colours, so the prompts keep crimson, gold and cyan for cloth, trim and gems only. Separately painted parts may differ in style; four trial parts must move well together before the rest is painted. Generated pictures carry an invisible SynthID watermark, and their use must be declared where a store asks for it.
