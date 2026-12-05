# The base look, ready for Figma

These three files are the app's current look (`src/shared/looks/base`) as Figma variables: every color, the corner sizes, the font, and the frosted-panel blur and opacity. One file per mode: `light`, `dark`, `contrast`. Each holds every variable, as Figma needs.

Left out, because Figma variables cannot hold them: the shadows and the page background. Describe those for each new look, or write them as values; they are added to the look's files by hand.

`font/sans` is `system-ui`, meaning the phone's own font. In a new look it may be one of the fonts the app carries: `Inter`, `Nunito Sans`, `Figtree`, `Poppins`, `Source Serif 4`.

## Import

1. In a new Figma file, open the Variables panel and import these three files as one collection with three modes, named `light`, `dark` and `contrast`. (Figma imports DTCG JSON natively; a plugin such as Variables Import does the same.)
2. Name the collection `Base`. Leave it as it is: it is the reference.
3. Duplicate the collection for each new look, then give Figma's AI the prompt in [PROMPT.md](PROMPT.md).

## Back to the app

Export each new collection (one file per mode), rename the files `light.tokens.json`, `dark.tokens.json`, `contrast.tokens.json`, and send them with a screenshot of each sample frame. The full guide is [docs/looks-in-figma.md](../../docs/looks-in-figma.md).
