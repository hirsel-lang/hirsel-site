# Self-hosted type

Geist is the variable text and display face, in the same WOFF2 cut as the approved Atlas
cover. See [the Geist licence](geist-LICENSE) and [upstream](https://github.com/vercel/geist-font).
GeistFallback adjusts Arial or Liberation Sans to the face's width and line box during loading.

JetBrains Mono 2.211 is the code face. The Latin WOFF2 comes from
[google/fonts](https://github.com/google/fonts/tree/main/ofl/jetbrainsmono), SIL Open Font
License 1.1. It keeps weights 400 to 700, with ligatures disabled so operators stay as typed.
The build copies both fonts unchanged. Face declarations live in `site/site.css`.
