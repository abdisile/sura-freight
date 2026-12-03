# Design system (website and app)

**Revised again 2026-11-28 at your request:** a modern blue logistics look from the second reference you sent (a blue header block with large rounded bottom corners, the first white card overlapping its edge, icon tiles, a milestone tracker, a clean bottom tab bar). It replaces the green version from earlier the same day, which replaced the navy/cream/coral palette of 2026-11-12. The animations stay as they were. The name, logo and domain are still placeholders (D-02).

## Logo (PLACEHOLDER D-02)

**"Route F"** (2026-11-29, your request for a better logo): the letter F drawn as a route, from a start ring at its foot to an amber arrow at the end of the top bar, i.e. goods moving from pickup to delivery. 48-unit grid, rounded tile (radius 14).

- **On white or dark backgrounds, and the app icon:** blue-to-aqua tile (`#1640B8 → #1F5BF0 → #06B6D4`), white F, amber `#FBBF24` arrow.
- **On blue headers and the splash:** white tile, blue `#1F5BF0` F, amber `#F59E0B` arrow.

Sources: `apps/mobile/assets/brand/mark.svg` and `mark-on-blue.svg` (see that folder's README for the icon sizes). The website draws the same geometry. It stays a placeholder until the business name and logo are decided.

## Website: premium look (2026-11-30, your request)

The website no longer has to match the app. It keeps the logo, the blue brand, the amber call to action and the status colours, and adds:

- **Night** sections, always dark in both themes: `night-950 #040714`, `night-900 #070C24`, `night-800 #0C1440`. They are used for the landing hero, the timeline, the call to action, the footer and the dashboard sidebar.
- **Violet** (`#7C3AED` / `#8B5CF6`) for **aurora** gradients (blue → violet → aqua). Gradients are only used on dark backgrounds, where every stop is light enough for the text.
- **Landing navigation:** a floating glass pill. Its fill keeps 4.5:1 for every control over anything behind it. On phones, a menu sheet.
- **Dashboards:**
  - A night sidebar (a drawer on phones) and a frosted top bar with the breadcrumb, theme, language, the bell and the account menu.
  - Page content on a soft `wash` (`#F4F6FB` light).
  - Plain page headers, with night-blue banners for home and detail pages.
  - Tables for lists: sorting, pages, phone cards, loading shapes and empty states.
- **Motion:** CSS and IntersectionObserver only. Animations pause off screen, and everything is drawn and still with reduced motion.

## Landing page (2026-12-03, your request)

Replaces the night/aurora/glass ideas above for the landing page: solid colours only, no gradients, glows, blurred shapes, glass or grid/dot patterns.

- **Colours:** white (charcoal in dark mode), hairline borders, soft neutral shadows, brand blue, amber only for "Request transport", and one solid dark "night" colour (`#0B1220`) for the trust band and the drivers card.
- **Navigation bar:** corners = button radius + the gap around the button (10px + 6–8px = 16px / 18px), not a full pill. Change them together. A thin blue bar along its bottom edge shows how far down the page you are.
- **Sections:** hero (headline, two buttons, product facts, the route map), a ticker of goods and promises, the app (four real screenshots in a phone, auto-advancing tabs), how it works (customer / driver switch), the feature grid with small moving pictures, customers and drivers, trust band, questions, the blue closing panel, footer.
- **Motion** (code: `apps/web/src/components/landing/landing.css`): transform and opacity, plus a few short line drawings.
  - The hero animates from the first paint with CSS only.
  - Sections rise in as they scroll into view (CSS scroll-driven animations; browsers without them simply show the content, so nothing waits for JavaScript).
  - Small loops run only while their section is on screen, and every loop starts and ends on its finished picture, which is also what reduced motion shows.
- **Honest content:** product facts only (3 languages, 7 goods types, 3 vehicle sizes, 4 steps). Amounts and times in pictures are marked "Example"; the map is marked "Illustration".
- **Speed:** screenshots go through the image optimiser at the size shown (about 15–50 KB each instead of 250 KB), and only two load up front. The Supabase client is only fetched for visitors with a session cookie. Only the basic Latin fonts are preloaded; the Ethiopic font loads on Amharic pages, and the odd Amharic word on English and Afaan Oromoo pages uses the device's own Ethiopic font.

## Brand colours

Blue as the brand, a warm amber as the accent, green only for "done", red only for problems.

**Light only (your request, 2026-11-28):** white pages and white cards like the reference, whatever the phone or browser setting. The dark column below is kept for reference only and is not used.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `brand-900` | `#0A1B4D` | | deepest gradient stop (splash, sign-in) |
| `brand-800` | `#0F2A75` | | native splash background |
| `brand-700` | `#1640B8` | | header gradient start |
| `brand-600` | `#1F5BF0` | `#5B8CFF` | **primary**: buttons, active tab, links, app icon |
| `brand-500` | `#3B7BFF` | | header gradient end |
| `brand-400` | `#6E9DFF` | | |
| `brand-200` | `#C7D8FF` | | |
| `brand-100` | `#E2EBFF` | `#1A2A52` | chips, active tab pill |
| `brand-50` | `#F1F5FF` | `#141F3D` | icon tile and pill backgrounds |
| `sun` | `#F59E0B` | | accent: "needs action", badges, the truck |
| `sun-100` | `#FEF3C7` | | waiting chip background |
| `success` | `#16A34A` | `#4ADE80` | done, delivered, "Live" |
| `success-100` | `#DCFCE7` | | done chip background |
| `danger` | `#E5484D` | | errors, rejected |
| `danger-100` | `#FDE7E8` | | |
| `ink` | `#0F172A` | | text |
| `ink-2` | `#334155` | | secondary text |
| `muted` | `#64748B` | | hints, labels |
| `line` | `#E2E8F0` | `#23304A` | borders, dividers |
| `surface` | `#FFFFFF` | `#121A2C` | cards |
| `canvas` | `#FFFFFF` | | page background (white) |

The app's exact values live in `apps/mobile/src/constants/theme.ts`; the website's in its CSS tokens.

**Aqua as a third colour (your request, 2026-11-29).** On the website it is used for gradients (blue → aqua), glows behind the phones, highlighted words and chart bars, and lightly on role pages. In the app it is one of the four soft tints for quick actions and goods icons. Text in aqua uses `#0E7490` (5.4:1 on white). Status colours keep their meanings.

**Gradients:**
- **Header:** `#1640B8 → #1F5BF0 → #3B7BFF`, top-left to bottom-right.
- **Deep** (splash, welcome and sign-in): `#0A1B4D → #0F2A75 → #1640B8`.

**Rules:**
- Text on blue is white.
- Amber surfaces use dark text (`#92400E` on `sun-100` for chips), never white.
- Contrast is at least 4.5:1 for body text.

## Type

| Role | Font | Weights |
| --- | --- | --- |
| Headings, numbers in stat cards, buttons | **Poppins** (app), **Sora** (website) | 600, 700, 800 |
| Highlighted words in website headlines | **Instrument Serif** italic | 400 |
| Body, labels, inputs | **Plus Jakarta Sans** | 400, 500, 600, 700 |
| Amharic (all roles) | **Noto Sans Ethiopic** | 400, 600, 700/800 |

Use tabular numbers for money and counts. Poppins and Plus Jakarta Sans have no Ethiopic letters, so Amharic always falls back to Noto Sans Ethiopic. The text audit enforces this in the app.

## Shapes and depth

- **Radius:** 12 for inputs, 16 for cards and tiles, 24 for hero cards and sheets, 999 for pills, chips and the primary button.
- **Header block:** a blue gradient block at the top of every app screen and the website's role dashboards, with large rounded bottom corners (32px in the app, 40px on the welcome screen) and two faint decorative circles. The first card overlaps its bottom edge by about 26px.
- **Cards:** white surface, 1px `line` border, soft blue-tinted shadow. Lift slightly on hover (web).
- **Milestone tracker** (booking detail): Booked → Paid → On the way → Delivered as four connected circles; the current one pulses. The full step-by-step history is behind "Show all steps".
- **Icon tiles** (quick actions, like the reference's Logistics/Courier tiles): 56px square, radius 16, `brand-50` background, `brand-600` icon, label under it.
- **Stat cards:** icon chip, a big number (Poppins 700), a label, and optionally a trend pill (`+12% this week`, green up or red down). Trends are computed from real data only.
- **Home screens (customer and driver, the same layout):**
  - Blue header: an avatar with initials (opens the account), a time-of-day icon with "Good evening", the first name, the bell, and a short headline.
  - The customer gets a white search-style button, "Where are you sending goods?". The driver gets a small "Approved driver" badge, or their registration status.
  - One summary card with three numbers side by side, then four round quick actions with soft tints (blue, amber, green, aqua).
  - Compact list rows with a tinted icon, the route in bold, a muted second line and a status chip.
- **Long lists** (bookings, jobs): only the rows on screen are drawn. Jobs have a search field and sort options (closing soon, collection day, heaviest).
- **Bidding countdown:** a live hh:mm:ss chip on job rows, and large boxes on the job page. It turns red with under an hour left; at zero the job leaves the list and the bid form closes.
- **Confirmations:** destructive actions such as signing out ask first in a small centred dialog with Cancel and a red confirm button.

## Status colours (bookings, documents, payments)

| Group | Colour | Statuses |
| --- | --- | --- |
| Waiting for someone | `sun` | submitted, under_review, quoted, awaiting_payment, payment_review, delivery_review, pending review |
| Moving | `brand-600` on `brand-100` | bidding_open, driver_selected, paid, advance_paid, collected, in_transit |
| Done | `success` on `success-100` | delivered, settled, approved, verified |
| Problem | `danger` | rejected, suspended, changes_requested, payment rejected |
| Not started | `muted` | draft |

## Motion

- **Entrance:** fade + rise 12px, 400ms, ease-out `cubic-bezier(0.22, 1, 0.36, 1)`, staggered 60ms per item.
- **Press:** scale 0.97 with a spring. No vibration on taps (your request, 2026-11-29).
- **Numbers** count up over 800ms the first time they appear.
- **Loading** uses skeleton shapes with a soft shimmer, not spinners, except inside buttons.
- **Splash (app):** the logo tile pops in, the truck drives across, the name fades up, then the curtain lifts into the first screen.
- Always respect reduced-motion settings (`prefers-reduced-motion`; Reanimated `ReduceMotion.System`).

## Content rules (unchanged)

- Every visible text goes through i18n keys in en, om and am. Afaan Oromo and Amharic texts are machine drafts marked for review.
- **No invented numbers.** Marketing pages show product facts, never made-up counts, ratings or reviews. Dashboards show real data from the database.
- Customers and drivers never see each other's contact details anywhere, including in new UI.
