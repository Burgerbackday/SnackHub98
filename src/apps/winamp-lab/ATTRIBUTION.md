# Webamp Attribution & License Notice

This directory (`src/apps/winamp-lab/`) contains code, geometry definitions, and concepts derived from or inspired by **Webamp**, created by Jordan Eldredge and contributors.

* **Repository:** [https://github.com/captbaritone/webamp](https://github.com/captbaritone/webamp)
* **Author:** Jordan Eldredge (captbaritone)
* **Original License:** MIT License

---

## MIT License

Copyright (c) 2014-2024 Jordan Eldredge

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

## Ported Components & Logic

The following files and concepts in `src/apps/winamp-lab/` are derived from Webamp:

1. **`catalog/skin-sprites.ts`**:
   - Sprite coordinate mapping tables ($X, Y, \text{Width}, \text{Height}$) adapted from `packages/webamp/js/skinSprites.ts`.
   - Character font lookup mapping for `TEXT.BMP` ($5 \times 6$ px matrix).

2. **`catalog/layout-geometry.ts`**:
   - Layout coordinates and control placements adapted from `packages/webamp/css/main-window.css`.

3. **`parser/config-parser.ts`**:
   - Parsing rules for `VISCOLOR.TXT`, `PLEDIT.TXT`, and `REGION.TXT` adapted from `packages/webamp/js/regionParser.ts` and `packages/webamp/js/utils.ts`.

4. **`parser/wsz-parser.ts`**:
   - Skin archive extraction logic and case-insensitive filename handling adapted from `packages/webamp/js/skinParserUtils.ts`.

---

## Notice Regarding Winamp Proprietary Assets

Winamp is a registered trademark of Nullsoft / Llama Group. The original Winamp 2.91 user interface bitmaps and layout are property of their respective copyright holders. This implementation is an educational research and laboratory emulator designed for compatibility validation in React Native / Expo.
