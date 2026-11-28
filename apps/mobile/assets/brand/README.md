# App icon source (PLACEHOLDER D-02)

`mark.svg` is the truck mark from the website header, used until the brand and logo are decided (D-02). Colours follow `docs/DESIGN.md` (green brand, 2026-11-28); the in-app `BrandMark` component draws the same truck.

The PNGs in `../images` are rendered from it:

| File | Size | Content |
| --- | --- | --- |
| `icon.png` | 1024 | green (`#0E8A41`) square, white truck (iOS rounds the corners itself) |
| `android-icon-background.png` | 512 | green `#0E8A41` |
| `android-icon-foreground.png` | 512 | white truck inside the centre 66 % (launchers crop the edges) |
| `android-icon-monochrome.png` | 432 | black truck on transparent (Android themed icons) |
| `favicon.png` | 48 | green rounded square with a white truck (web preview) |
| `splash-icon.png` | 256 | white rounded square with a green truck, on the green splash |

When the real logo arrives, replace `mark.svg` and re-export these sizes (any design tool will do). Keep the
Android foreground inside the centre 66 %.
