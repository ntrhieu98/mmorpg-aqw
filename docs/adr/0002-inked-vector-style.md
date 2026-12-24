# Inked vector art, as in the original AQW

**Superseded by [ADR 0005](0005-painted-style.md).**

Heroes, items, monsters and maps are drawn as vector art with dark ink outlines and flat cel shading, because the original Flash game on aq.com is the reference for the look (not AQW Infinity on aq2d.com). We first chose the warm painted "B" style from `aqw-rea-painted/`, then dropped it: painted art could match AQW only in layout, and its layers are harder to cut, recolour and swap. That handoff now serves only for layout and ideas, and `docs/ART_DIRECTION.md` keeps its inked-vector direction. The designs themselves stay original (ADR 0001).

## Consequences

Each part is drawn as its own vector piece, kept as SVG, exported to 2x PNG with padding around the edges, and drawn by PixiJS. Detailed armor needs an artist, or AI images redrawn as vectors. One body wearing two armors without gaps at the joints must pass before more art is made.
