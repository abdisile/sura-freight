# Brand mark (PLACEHOLDER D-02)

"Route F": the letter F drawn as a route, from the start ring at its foot to the amber arrow at the end of the top bar (freight moving from pickup to delivery). It stays a placeholder until the business name and logo are decided (D-02).

| File | Use |
| --- | --- |
| `mark.svg` | Blue-to-aqua tile (`#1640B8 → #1F5BF0 → #06B6D4`), white F, amber `#FBBF24` arrow. On white backgrounds and for the app icon. |
| `mark-on-blue.svg` | White tile, blue `#1F5BF0` F, amber `#F59E0B` arrow. On blue headers and the splash. |

The in-app `BrandMark` component (`src/components/brand-mark.tsx`) and the website's `BrandMark` draw the same geometry (48-unit grid).

The PNGs in `../images` are rendered from it:

| File | Size | Content |
| --- | --- | --- |
| `icon.png` | 1024 | full-bleed gradient with the mark at 86 % (iOS rounds the corners itself) |
| `android-icon-background.png` | 512 | the gradient |
| `android-icon-foreground.png` | 512 | the mark at 64 %, so it stays inside the launcher's safe circle |
| `android-icon-monochrome.png` | 432 | the mark in black (Android themed icons) |
| `favicon.png` | 48 | the rounded gradient tile (web preview) |
| `splash-icon.png` | 256 | `mark-on-blue.svg` (white tile) on the deep-blue splash |

When the real logo arrives, replace both SVGs and re-export these sizes (any design tool will do). Keep the Android foreground inside the centre circle (about 60 % of the canvas).
