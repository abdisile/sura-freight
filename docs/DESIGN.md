# Design system (website and app)

**Revised 2026-11-28 at your request:** a modern green look inspired by the reference you sent (green curved headers, white rounded cards, icon tiles, stat cards with trends, a clean bottom tab bar). It replaces the navy/cream/coral palette of 2026-11-12. The name, logo and domain are still placeholders (D-02).

## Brand colours

Green from the Ethiopian flag as the brand, its sun yellow as the accent, its red only for problems.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `brand-900` | `#06371B` | | deepest header gradient stop |
| `brand-800` | `#075227` | | |
| `brand-700` | `#0A6B33` | | headers, hero gradient start |
| `brand-600` | `#0E8A41` | `#2FBF66` | **primary**: buttons, active tab, links |
| `brand-500` | `#16A34A` | | gradient end, success |
| `brand-200` | `#BDECCD` | | |
| `brand-100` | `#DDF6E6` | `#173A26` | chips, icon tile background |
| `brand-50` | `#EFFBF3` | `#102A1B` | soft fills |
| `sun` | `#F5B70A` | `#F5C542` | accent: "needs action", highlights, badges |
| `sun-100` | `#FFF4CC` | `#3A3010` | sun chip background |
| `danger` | `#D83B3B` | `#F06A6A` | errors, rejected |
| `danger-100` | `#FDE3E3` | `#3A1717` | |
| `ink` | `#0F1A14` | `#E9F2EC` | text |
| `ink-2` | `#36443C` | `#C3D2C9` | secondary text |
| `muted` | `#66756C` | `#9DB0A5` | hints, labels |
| `line` | `#E2EAE5` | `#22352B` | borders, dividers |
| `surface` | `#FFFFFF` | `#111C16` | cards |
| `canvas` | `#F3F7F4` | `#0A120D` | page background |

**Gradients:**
- **Hero/header:** `linear-gradient(135deg, #0A6B33 0%, #0E8A41 55%, #16A34A 100%)`.
- **Page wash** (behind dashboards, like the reference): `linear-gradient(180deg, #E6F7EC 0%, #F3F7F4 40%)`.

**Rules:**
- Buttons on green use white text.
- Sun-yellow surfaces use `ink` text, never white.
- Contrast is at least 4.5:1 for body text.

## Type

| Role | Font | Weights |
| --- | --- | --- |
| Headings, numbers in stat cards, buttons | **Poppins** | 600, 700, 800 |
| Body, labels, inputs | **Plus Jakarta Sans** | 400, 500, 600, 700 |
| Amharic (all roles) | **Noto Sans Ethiopic** | 400, 600, 700/800 |

Use tabular numbers for money and counts. Poppins and Plus Jakarta Sans have no Ethiopic letters, so Amharic always falls back to Noto Sans Ethiopic. The text audit enforces this in the app.

## Shapes and depth

- **Radius:** 12 for inputs, 16 for cards and tiles, 24 for hero cards and sheets, 999 for pills, chips and the primary button.
- **Curved header:** a green gradient block at the top of role home screens and the website's role dashboards, with a large bottom curve (SVG on the app, `rounded-b-[2.5rem]` or an SVG wave on the web), plus two faint decorative circles.
- **Cards:** white surface, 1px `line` border, shadow `0 10px 30px rgb(10 107 51 / 0.08)`. Lift slightly on hover (web).
- **Icon tiles** (quick actions, like the reference's Logistics/Courier tiles): 56px square, radius 16, `brand-50` background, `brand-600` icon, label under it.
- **Stat cards:** icon chip, a big number (Poppins 700), a label, and optionally a trend pill (`+12% this week`, green up or red down). Trends are computed from real data only.

## Status colours (bookings, documents, payments)

| Group | Colour | Statuses |
| --- | --- | --- |
| Waiting for someone | `sun` | submitted, under_review, quoted, awaiting_payment, payment_review, delivery_review, pending review |
| Moving | `brand-600` | bidding_open, driver_selected, paid, advance_paid, collected, in_transit |
| Done | `brand-800` on `brand-100` | delivered, settled, approved, verified |
| Problem | `danger` | rejected, suspended, changes_requested, payment rejected |
| Not started | `muted` | draft |

## Motion

- **Entrance:** fade + rise 12px, 400ms, ease-out `cubic-bezier(0.22, 1, 0.36, 1)`, staggered 60ms per item.
- **Press:** scale 0.97 with a spring. Light haptic on primary actions in the app.
- **Numbers** count up over 800ms the first time they appear.
- **Loading** uses skeleton shapes with a soft shimmer, not spinners, except inside buttons.
- **Splash (app):** the logo tile pops in, the truck drives across, the name fades up, then the curtain lifts into the first screen.
- Always respect reduced-motion settings (`prefers-reduced-motion`; Reanimated `ReduceMotion.System`).

## Content rules (unchanged)

- Every visible text goes through i18n keys in en, om and am. Afaan Oromo and Amharic texts are machine drafts marked for review.
- **No invented numbers.** Marketing pages show product facts, never made-up counts, ratings or reviews. Dashboards show real data from the database.
- Customers and drivers never see each other's contact details anywhere, including in new UI.
