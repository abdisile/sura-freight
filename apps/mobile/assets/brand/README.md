# App icon source (PLACEHOLDER D-02)

`mark.svg` is the truck mark from the website header, used until the brand and logo are decided (D-02).

The PNGs in `../images` are rendered from it:

| File | Size | Content |
| --- | --- | --- |
| `icon.png` | 1024 | coral square, navy truck (iOS rounds the corners itself) |
| `android-icon-background.png` | 512 | coral |
| `android-icon-foreground.png` | 512 | navy truck inside the centre 66 % (launchers crop the edges) |
| `android-icon-monochrome.png` | 432 | black truck on transparent (Android themed icons) |
| `favicon.png` | 48 | coral rounded square with truck (web preview) |
| `splash-icon.png` | 256 | coral rounded square with truck, on the navy splash |

When the real logo arrives, replace `mark.svg` and re-export these sizes (any design tool will do). Keep the
Android foreground inside the centre 66 %.
