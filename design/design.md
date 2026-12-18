# Linkly design system (v0.1)

The base UI spec for the Linkly mobile app. It was drawn from five reference images (an events list with stacked preview cards, a records grid, an A/B card carousel, a collection grid with a note editor, and an info card used for links). The references set the style only. No brand names, logos, product imagery or copy from them are used here.

It builds on what the prototype (`prototype/linkly-prototype.html`) already uses: the orange-red accent `#ff4f2e`, the link types (Repo, Video, Design, Article, Doc) and the statuses (To read, In use, Done, Archived).

---

## 1. What the references teach

| Reference | What to take | What to leave |
|---|---|---|
| **A. Events list with stacked cards** (the favourite) | A white card with a big title and a grey date, and below it a fan of 3–4 overlapping, slightly rotated, pastel "mini cards" that are cut off by the card's bottom edge. It shows *what's inside* without opening it. One floating black pill button for the main action. | Maps, people photos, event-specific content. |
| **B. Records grid** | A 2-column grid of rounded tiles: title, grey date, `•••` menu, and a large preview that bleeds off the bottom. Segmented title tabs (active one black with an orange underline). A soft grey search field. Plain-text dropdown filters plus a grid/list toggle. A black "Upload" pill in the header. | Medical content, the orange product imagery. |
| **C. A/B card carousel** | A two-tone greeting ("Good morning," in grey, the name in black). Small all-caps section labels with tracking. A horizontal carousel where one card is filled with the accent colour and the rest are neutral grey. Black/grey filter chips. A white summary row with a chevron. A/B shows that one accent colour carries the whole screen, so the accent should be a single swappable token. | Bank cards, card-issuer branding, the "Recommended" sticker style. |
| **D. Collection grid + note editor** | A collection header that is centred, with a meta line ("14 pieces · 2 days ago"). A mixed grid where pastel note tiles sit next to neutral item tiles. A bottom bar with a search pill and round icon buttons. A bottom sheet with labelled sections (colour swatches, chip rows with a leading ⊕, a row of 4 square action tiles). | Grocery products, voice notes, collaborators (no sharing with others in v1). |
| **E. Link info card** | A thumbnail filling the top, a white panel overlapping it with a notched top-right tab that holds a `⋮` button, a quiet meta line, a bold title, a divider, and a footer with an avatar stack and an icon stack. The expanded state slides the panel up to add a description and tag chips. | Avatars (no sharing in v1) and the third-party app icons (replaced by the site favicon). |

### Shared traits

- **Colour:** near-white canvas, white cards, near-black ink, one hot accent, plus a soft pastel set for content tiles. Colour is mostly neutral, so content and the one accent stand out.
- **Type:** one geometric/grotesk sans. Big bold screen titles (28–34 pt), medium card titles (17–20 pt), grey meta text. Hierarchy comes from size and grey-vs-black, not from many weights or colours.
- **Shape:** large radii (20–28 on cards), pill buttons and chips, circular icon buttons.
- **Depth:** almost none. Very soft, wide shadows or just a white card on an off-white page. Overlap and rotation give the depth on stacked tiles.
- **Space:** generous. 20–24 px page margins, 12–16 px gaps, lots of air above titles.
- **Primary action:** always black. The accent is for state and emphasis (selected tab underline, featured card), not for every button.

---

## 2. Reference → Linkly mapping

| Linkly screen / component | Built from | Notes |
|---|---|---|
| **Folder list (Home)** | A (stacked cards) + C (greeting, chips) | Each folder is a full-width card: name, "12 links · updated 2d ago", `•••`, and a fan of the 3–4 most recent link previews (thumbnail or type tile) peeking out of the bottom. This is the signature component. |
| **Folder detail / link grid** | D (header + mixed grid) + E (info card) | Centred title, meta line, filter icon. 1-column info cards by default, 2-column compact grid as an option. Note-only items use a butter panel. |
| **Link info card** | E (info card, added later) | Thumbnail on top, white info panel overlapping it with a notched `⋮` tab, meta line, title, divider, status + favicon footer. Compact and expanded (description + tags) states. See 4.2. |
| **Link row (list view)** | B list toggle | Compact 72 px row for the list mode of the same data. |
| **Add-link sheet** | D note editor sheet | URL field with paste button, live preview card, "Folder" chip row with leading ⊕, "Status" chips, optional note, black "Save" pill. |
| **Link actions sheet** | D action tiles | 4 square tiles: Open, Copy link, Share, Move. Destructive "Delete" as a text row below. |
| **Reminder / resurfacing card ("Still want these?")** | C featured card + A stacked tiles | An accent-filled card at the top of Home: "3 links waiting since last week", a small stack of their previews, two buttons: "Review" (white on accent) and "Later" (text). |
| **Search** | B search field + D bottom search pill | Search pill in the bottom bar on Home; on focus it moves up into a full search screen with recent searches and results grouped by folder. |
| **Filter chips** | C chips | `All · To read · In use · Done` and type chips. Selected = black fill, white text. Unselected = grey fill. |
| **Tabs (Folders / All links)** | B title tabs | Large text tabs, active one ink with a 3 px accent underline. |
| **Bottom bar** | D | Search pill + sort button + round ⊕ add button. Floats above content with a white fade behind it. |
| **Primary floating action** | A "Create new event" | Used for empty states and single-action screens, e.g. "New folder". |
| **Folder colour picker** | D swatches | Each folder gets a pastel; it tints the folder's stacked tiles and header. |

---

## 3. Tokens

Colours come from [BoardUI](https://www.boardui.com) (`npx boardui init`, v0.5.12): neutral greys with a blue accent. Where other sections mention orange or black buttons and chips, this section wins.

All values are in points (iOS) / dp (Android). Names are written as CSS custom properties; map them 1:1 to the app's theme object.

### 3.1 Colour — neutrals (light)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F7F7F7` | Screen background (off-white, like refs A and B) |
| `--surface` | `#FFFFFF` | Cards, sheets, bottom bar |
| `--surface-2` | `#EBEBEB` | Search field, unselected chips, action tiles, tile insets |
| `--surface-3` | `#D4D4D4` | Pressed state of surface-2, dividers on grey |
| `--line` | `#EBEBEB` | 1 px hairlines (use sparingly) |
| `--ink` | `#0A0A0A` | Titles, primary text |
| `--ink-2` | `#404040` | Body text |
| `--mute` | `#737373` | Meta text, dates, placeholders, inactive tabs |
| `--mute-2` | `#A1A1A1` | Disabled text, empty check circles |
| `--on-ink` | `#FFFFFF` | Text/icons on primary buttons |
| `--scrim` | `rgba(17,19,24,0.32)` | Behind sheets |

### 3.2 Colour — accent

| Token | Value | Use |
|---|---|---|
| `--accent` | `#155DFC` | Selected tab underline, reminder card fill, badges, focus ring, links in text |
| `--accent-press` | `#1447E6` | Pressed accent |
| `--primary` | `#155DFC` | Primary buttons and selected chips, the same in light and dark |
| `--accent-soft` | `#DBEAFE` | Accent tint backgrounds (e.g. "new" pill) |
| `--on-accent` | `#FFFFFF` | Text on accent |

White text on `#155DFC` passes WCAG AA at any size. On the dark-mode accent it passes for large or bold text only.

### 3.3 Colour — pastel tiles (folder and note colours)

Soft fills for stacked tiles and notes, each with an ink colour for text on top.

| Token | Fill | Ink on fill |
|---|---|---|
| `--tile-peach` | `#FFD6A7` | `#9F2D00` |
| `--tile-butter` | `#FFF085` | `#894B00` |
| `--tile-mint` | `#D8F999` | `#3C6300` |
| `--tile-sky` | `#BEDBFF` | `#193CB8` |
| `--tile-lilac` | `#F3E8FF` | `#9810FA` |
| `--tile-rose` | `#FFCCD3` | `#A50036` |
| `--tile-stone` | `#EBEBEB` | `#404040` |

### 3.4 Colour — link types

Used only for the small type badge and for the type tile shown when a link has no preview image.

| Type | Token | Value |
|---|---|---|
| Repo | `--type-repo` | `#262626` |
| Video | `--type-video` | `#E7000B` |
| Design | `--type-design` | `#9810FA` |
| Article | `--type-article` | `#155DFC` |
| Doc | `--type-doc` | `#F54900` |

### 3.5 Colour — status

| Status | Dot / icon | Chip fill (the selected filter is `--primary`) |
|---|---|---|
| To read | `--mute-2` empty circle | — |
| In use | `--accent` half-filled circle | `--accent-soft` |
| Done | `#497D00` check circle | `#DDF4E6` |
| Archived | `--mute` box icon | `--surface-2` |

### 3.6 Dark mode

| Token | Dark value |
|---|---|
| `--bg` | `#121212` |
| `--surface` | `#171717` |
| `--surface-2` | `#262626` |
| `--surface-3` | `#404040` |
| `--line` | `#262626` |
| `--ink` | `#FAFAFA` |
| `--ink-2` | `#D4D4D4` |
| `--mute` | `#A1A1A1` |
| `--mute-2` | `#525252` |
| `--on-ink` | `#FFFFFF` (the primary button stays blue) |
| `--accent` | `#2B7FFF` (lighter for contrast) |
| Pastel tiles | BoardUI's dark status colours: a deep fill with a bright ink of the same hue (see `theme.css`) |

This is a starting point. A dark-mode reference is still missing (see section 6).

### 3.7 Typography

One family: **Inter** (or **Manrope** for a rounder, friendlier feel closer to ref A). Fall back to the system font (SF Pro / Roboto). Use tabular numbers for counts and dates.

| Token | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| `display` | 34 / 40 | 700 | -0.8 | Screen title ("Folders"), greeting |
| `title-1` | 28 / 34 | 700 | -0.6 | Tab titles, sheet titles |
| `title-2` | 22 / 28 | 600 | -0.4 | Folder card name |
| `title-3` | 17 / 22 | 600 | -0.2 | Link tile title, section headers in sheets |
| `body` | 16 / 22 | 400 | 0 | Body, input text |
| `body-strong` | 16 / 22 | 600 | 0 | Buttons, chip labels (selected) |
| `callout` | 15 / 20 | 500 | 0 | Chips, list row title |
| `meta` | 14 / 18 | 400 | 0 | Dates, counts, domains (colour `--mute`) |
| `caption` | 12 / 16 | 500 | 0 | Badges, timestamps on tiles |
| `overline` | 12 / 16 | 600 | +1.2, uppercase | Section labels ("NEEDS ATTENTION") |

Rules:
- One `display` per screen.
- Two-tone headings are allowed for greetings: first part `--mute`, name `--ink` (ref C).
- Titles truncate with an ellipsis: 1 line on folder cards, 2 lines on link tiles.
- Meta text is always `--mute`, never smaller than 12.

### 3.8 Spacing (4-pt grid)

| Token | Value |
|---|---|
| `space-1` | 4 |
| `space-2` | 8 |
| `space-3` | 12 |
| `space-4` | 16 |
| `space-5` | 20 |
| `space-6` | 24 |
| `space-8` | 32 |
| `space-10` | 40 |
| `space-12` | 48 |

Layout:
- Page margin: **20** (phones < 390 wide: 16).
- Gap between folder cards: **16**. Gap in the link grid: **12** both ways.
- Card inner padding: **20** (top/sides), preview area bleeds to the bottom edge with no padding.
- Screen title: **24** below the status bar/nav, **20** above the first content.
- Section label to content: **12**. Between sections: **32**.
- Content bottom padding: bottom bar height + **24** so the last row is never hidden.

### 3.9 Radius

| Token | Value | Use |
|---|---|---|
| `radius-xs` | 8 | Badges, small thumbnails |
| `radius-sm` | 12 | Mini tiles inside the stack, inputs inside sheets |
| `radius-md` | 16 | Action tiles, list-row thumbnails |
| `radius-lg` | 24 | Link tiles, folder cards |
| `radius-xl` | 28 | Bottom sheets (top corners), reminder card |
| `radius-pill` | 999 | Buttons, chips, search field |

### 3.10 Elevation

Keep it flat. Most separation comes from white on off-white.

| Token | Value | Use |
|---|---|---|
| `elev-0` | none | Tiles in a grid |
| `elev-1` | `0 1px 2px rgba(17,19,24,.04), 0 8px 24px rgba(17,19,24,.06)` | Folder cards, bottom bar |
| `elev-2` | `0 12px 32px rgba(17,19,24,.12)` | Floating pill button, stacked mini tiles |
| `elev-3` | `0 -8px 40px rgba(17,19,24,.16)` | Bottom sheets |

In dark mode drop shadows and use `--surface` vs `--bg` contrast plus a 1 px `--line` border on cards.

### 3.11 Icons

- Line icons, 1.75 px stroke, rounded caps (Lucide or Phosphor "regular").
- Sizes: 20 in buttons and chips, 24 in nav, 16 in badges.
- Icon buttons: 44×44 hit area, visible circle 40 in `--surface` or `--surface-2`.

### 3.12 Motion

| Token | Value | Use |
|---|---|---|
| `dur-fast` | 120 ms | Press states, chip select |
| `dur-base` | 220 ms | Tile/stack transitions, tab underline |
| `dur-sheet` | 320 ms | Sheet open/close |
| `ease-out` | `cubic-bezier(.2,.8,.2,1)` | Most enter animations |
| `spring` | stiffness 380, damping 32 | Sheets, stack fan-out |

- Press: scale to 0.97 with `dur-fast`.
- On folder open, the stacked tiles fan out and become the grid (shared-element transition). This is the hero moment.
- Respect "reduce motion": swap scale/fan-out for a cross-fade.

---

## 4. Components

### 4.1 Folder card (stacked preview) — signature component

```
┌──────────────────────────────────────────┐  radius-lg, surface, elev-1
│  Internships                       •••   │  title-2 / 40×40 icon button
│  12 links · updated 2d ago               │  meta, mute
│                                          │  space-4
│    ╭────╮╭─────╮ ╭──────╮╭─────╮          │  stack area, 132 high
│    │ ▣  ││ ▶   │ │ Note │││    │          │  clipped by card bottom
└────┴────┴┴─────┴─┴──────┴┴─────┴──────────┘
```

- Size: full width, height 228 (header 96 + stack 132).
- Stack: 3–4 mini tiles, each 128×148, `radius-sm`, `elev-2`.
  - Offsets from the left: 8, 92, 176, 260 (scale these with the card width so the last tile is cut by the right edge).
  - Rotation: −6°, −2°, +3°, +6°. Vertical offset: 28, 12, 0, 16. Tiles are clipped by the card's bottom edge so about 70% of each tile shows.
  - Order: newest link on top (rightmost, highest z).
- Mini tile content, by priority:
  1. The link's preview image (cover, top 60%) + 2-line title in `caption`.
  2. No image: type tile, the folder's pastel fill, type icon + type name in `title-3` + domain.
  3. A link with a note: butter note tile with the first lines of the note.
- Empty folder: a single dashed-outline tile with "+ Add a link".
- States: pressed = scale 0.98; long-press = actions sheet (Rename, Colour, Pin, Delete).
- Accessibility label: "Internships folder, 12 links, updated 2 days ago."

### 4.2 Link info card

Based on reference E. A thumbnail fills the top of the card, and a white info panel overlaps it from below. The panel's top-right corner rises into a small notched tab that holds the `⋮` menu button. There are two states. **Compact** shows the meta line, title and footer. **Expanded** slides the panel up over the thumbnail to add the description and tags.

```
COMPACT                                  EXPANDED
┌──────────────────────────────┐        ┌──────────────────────────────┐
│ ╭──────────────────────────╮ │        │ ╭──────────────────────────╮ │
│ │                          │ │        │ │ thumbnail (peeks 56)   ╭─┴─╮
│ │        thumbnail         │ │        │ ╰────────────────────────┤ ⋮ │
│ │                        ╭─┴─╮      │ Saved 5 days ago · figma.com │
│ ╰────────────────────────┤ ⋮ │      │ Portfolio case study layout  │
│ Saved 5 days ago · figma.com │        │ ──────────────────────────── │
│ Portfolio case study layout  │        │ Clean grid for a UX case     │
│ ──────────────────────────── │        │ study with process steps.    │
│ ● To read · Design    (F)(▣) │        │ (#portfolio) (#ux)           │
└──────────────────────────────┘        │ ──────────────────────────── │
                                         │ ● To read · Design    (F)(▣) │
                                         └──────────────────────────────┘
```

**Anatomy, top to bottom**

| Part | Spec |
|---|---|
| Card shell | `--surface`, `radius-lg` (24), `elev-1`, 8 px inner padding all round so the thumbnail sits inset like a framed photo. |
| Thumbnail | The link's preview image, `object-fit: cover`, radius 18 (24 minus the 8 inset). Height 55% of card width in compact. No image: the folder's pastel fill with the site favicon (32, on a white tile) centred and the domain under it in `caption`. If the favicon fails to load, the type icon takes its place. |
| Info panel | `--surface`, overlaps the bottom 16 px of the thumbnail. Top-left corner radius 18. Padding 12 at the sides (20 from the card edge counting the shell), 16 top, 12 bottom. |
| Notched menu tab | The panel's top-right rises 20 px above its top edge into a 52×36 tab, joined to the thumbnail by 12 px concave curves on both sides. Inside: a 36×28 `--surface-2` pill with a vertical `⋮` icon (16). Hit area 44×44. Opens the link actions sheet (4.13). |
| Meta line | `meta`, `--mute`: "Saved 5 days ago · figma.com". The separator is a 3 px `--mute-2` dot with 6 px on each side. Show the domain, not the full URL. |
| Title | `title-3` (17/22, 600), `--ink`, 2 lines max with an ellipsis. 4 px below the meta line. |
| Divider | 1 px `--line`, 12 above and below. |
| Description (expanded only) | `callout` 15/20, `--mute`, 3 lines max. Taken from the page's meta description, or from the user's note if there is one (shown with a small note icon in front). |
| Tags (expanded only) | 8 below the description. Chips 28 high, padding 0 12, `caption` weight 500, 1 px `--line` border, `--surface` fill, pill. Show up to 3, then a "+2" chip. A second divider follows. |
| Footer, left | Status pill: 8 px status dot (colours from 3.5) and the status name in `caption` `--ink-2`, then " · " and the type name in `--mute`. Tapping the pill cycles the status. |
| Footer, right | Icon stack: the site favicon (28 circle with a 2 px `--surface` ring) overlapping the type icon (28 circle, type colour fill, white 14 icon) by 8 px, favicon on top. If the favicon fails to load, show only the type icon. This replaces the reference's app-icon stack. |

The reference's avatar stack is left out because v1 has no shared folders. If sharing comes later, avatars go on the footer's left (28 circles, −8 overlap, a "+3" counter on `--surface-2`) and the status pill moves up into the meta line.

**Sizes**

| Layout | Width | Compact height | Notes |
|---|---|---|---|
| 1 column (default "Cards" view in folder detail) | screen − 40 (350 on a 390 phone) | ≈ 340 | Full anatomy. |
| 2 column grid | (screen − 52) / 2 (≈ 169) | ≈ 250 | Thumbnail height 50% of width. Meta line shows only the time ("5d ago"). Title in `callout` weight 600, 2 lines. Footer keeps the status dot and icon stack and drops the words. Expanding opens the actions sheet with the expanded card as its header, instead of expanding in place. |
| Horizontal carousel (Home, "Recently saved") | 280 | ≈ 300 | Full anatomy, snaps to each card's left edge. |

**States and behaviour**

- **Compact to expanded:** tap the panel or swipe up on it (1 column and carousel). The panel's top edge moves up by the height of the description and tags, covering the thumbnail but leaving at least 56 px of it visible. The card's height stays the same, so the list never reflows. Motion: `dur-base` with `spring`, description and tags fade in over the last 60%. Tap again or scroll away to collapse. With reduce motion on, cross-fade instead.
- **Open the link:** tap the thumbnail. **Actions:** tap `⋮` or long-press anywhere on the card.
- **Pressed:** the card scales to 0.98.
- **Done:** the thumbnail desaturates to 60% and the status dot becomes a small check. **Archived:** the whole card at 60% opacity.
- **Loading preview:** thumbnail and title as `--surface-2` shimmer blocks. The meta line shows the domain right away.
- **Preview failed:** fallback thumbnail (pastel + favicon, or type icon), and the title falls back to domain + path.
- **Note-only item:** same shell with no thumbnail. The panel uses `--tile-butter`, the menu tab sits in the card's top-right corner, and the note text uses the title slot (up to 4 lines).

**Dark mode:** shell and panel on `--surface`, a 1 px `--line` border on the shell instead of the shadow, menu pill on `--surface-2`. Fill the notch curves with the panel colour, never transparency.

**Build note:** draw the panel and its tab as one path so the concave curves have no seams (`react-native-svg` with a path computed from the card width in React Native, or a custom `Shape` in SwiftUI).

**Accessibility label:** "Portfolio case study layout, figma.com, design, to read, saved 5 days ago." The menu button is labelled "More actions".

### 4.3 Link row (list view)

- Height 72, padding 0 20. 48×48 thumbnail `radius-md` · title (`callout`, 1 line) + domain · date (`meta`) · status circle trailing.
- Separator: none; 4 px gap and rows on `surface` inside a grouped card, or hairline `--line` inset 76.

### 4.4 Reminder card ("Still want these?")

- Full width, `--accent` fill, `radius-xl`, padding 20, height ~180.
- Overline "FROM LAST WEEK" (white 80%), title `title-2` white: "3 links are still waiting".
- Right side: mini stack of 3 preview tiles (80×96, rotated like 4.1), partly cut off by the card's right edge.
- Buttons: "Review" (white pill, ink text, height 40) and "Not now" (text button, white).
- One reminder card at a time, at the top of Home. Dismissing slides it up and collapses the space.

### 4.5 Buttons

| Variant | Spec |
|---|---|
| Primary | `--ink` fill, `--on-ink` text, `body-strong`, height 52, padding 0 28, pill. Optional leading icon 20. |
| Floating primary | Primary + `elev-2`, centred, 24 above the home indicator (ref A). |
| Compact primary | Height 40, padding 0 18 (header "Add" button, ref B). |
| Secondary | `--surface-2` fill, `--ink` text. |
| On-accent | White fill, `--ink` text (only on accent surfaces). |
| Text | No fill, `--ink` or `--accent` text, 44 hit area. |
| Icon button | 40 circle, `--surface` (on bg) or `--surface-2` (on surface), icon 20. |
| Add (bottom bar) | 48 circle, 1.75 stroke outline `--ink`, ⊕ icon 24 (ref D). Filled `--ink` variant when it's the only action. |

States: pressed = 0.97 scale + 8% darker; disabled = 40% opacity; loading = spinner replaces label, width fixed.

### 4.6 Chips

- Height 36, padding 0 16, `callout`, pill.
- Unselected: `--surface-2` fill, `--ink` text.
- Selected: `--ink` fill, `--on-ink` text, weight 600.
- With count: "To read 8", count in `--mute` (unselected) or 70% white (selected).
- Add chip: 36 circle with ⊕ (ref D), placed first in editable rows.
- Rows scroll horizontally, 8 gap, 20 leading inset, no scrollbar, fade at the right edge.

### 4.7 Search field

- Height 48, `--surface-2`, pill, padding 0 16, search icon 20 `--mute`, placeholder "Search links, notes, tags" in `--mute`.
- Focused: `--surface` fill, 1.5 px `--ink` border, cancel text button appears on the right.
- In the bottom bar it is a 48-high pill that fills the space left of the sort and add buttons.

### 4.8 Tabs (large text)

- `title-1`, inactive `--mute-2`, active `--ink`. Gap 20.
- Active underline: 3 px `--accent`, width = label width, 6 below the baseline, animates position with `dur-base`.

### 4.9 Dropdown filter + view toggle (ref B)

- Dropdown: `callout` `--mute` + chevron 16; opens a small menu sheet. Example: "All types ▾" "Newest ▾".
- View toggle: two 40×40 icon buttons (grid, list); active one gets a `--surface` circle with `elev-1`.

### 4.10 Bottom bar

- Floating, 20 side margins, 12 above the home indicator.
- Contents: search pill (flex) · sort icon button · add button.
- Background: none; a 96 high gradient from `--bg` 0% to 100% sits behind it so tiles fade out.

### 4.11 Bottom sheet

- `--surface`, top radius `radius-xl`, `elev-3`, grabber 36×5 `--surface-3` 8 from the top.
- Padding 20, sections 24 apart, section label `meta` `--mute` (sentence case, like ref D) 8 above its content.
- Detents: medium (~55%) and large. Swipe down or tap scrim to close.

### 4.12 Add-link sheet

Order top to bottom:
1. Title "Save a link" (`title-1`).
2. URL field (search-field style, no icon) with a trailing "Paste" text button; auto-fills from the clipboard if it holds a URL.
3. Preview card: link tile in list form (4.3) with a shimmer skeleton while the preview loads; the error state shows the domain and a "No preview" type tile.
4. "Folder" chip row: ⊕ chip, then folders (selected = ink). Each chip has a 10 dot of the folder's colour.
5. "Status" chip row: To read (default) · In use · Done.
6. "Note" optional multiline field, `--surface-2`, `radius-sm`, min height 88.
7. Primary button "Save" full width, pinned above the keyboard.

### 4.13 Link actions sheet

- Header: link row (4.3) without the status.
- Row of 4 square action tiles (ref D): each 1fr wide, 72 high, `--surface-2`, `radius-md`, icon 20 over `caption` label. Open · Copy link · Share · Move.
- "View image" row when the link has a preview image: opens it whole, full screen on black. Image links (Pinterest pins, direct image files) also get a round button for this on the card's thumbnail, top right.
- Below: list rows "Change status", "Edit note", "Set reminder", then "Delete link" in `#E7000B`.
- "Set reminder" opens a sheet: a Day chip row (today and the next 13 days), a Time chip row (6:00 to 23:00, on the hour) and Save. Once set, the row reads "Reminder: Sat, Dec 12, 9:00 AM" and the sheet also offers "Remove reminder".

### 4.14 Colour picker (folder)

- 7 swatches, 32 circles, 12 gap. Selected: 2 px `--surface` inner ring + 2 px `--ink` outer ring.

### 4.15 Section header

- `overline` `--mute` on the left, optional "See all" text button on the right (`callout`, `--ink`). 32 above, 12 below.

### 4.16 Toast / snackbar

- `--ink` fill, `--on-ink` text, `callout`, pill, height 48, 20 margins, above the bottom bar. Optional action ("Undo") in `--accent` weight 600. Auto-hide 4 s.

### 4.17 Empty state

- Centred in the content area: a fan of 3 dashed-outline mini tiles (the stack shape, no content), `title-2` headline, `body` `--mute` line, floating primary button. Example: "No links here yet" / "Save one from any app with the share button." / "Add a link".

### 4.18 Skeletons

- `--surface-2` blocks matching the final layout, shimmer 1.2 s, no spinner on list screens.

---

## 5. Screen layouts

### Home (Folders)
1. Top row: small app mark (left), bell icon button and avatar (right) — ref C.
2. Greeting `display` two-tone: "Good morning, **Ayesha**".
3. Reminder card (4.4), if any.
4. Chips: All · Pinned · Recent.
5. "Recently saved" section header (4.15) and a carousel of link info cards (4.2), 280 wide.
6. Folder cards (4.1), 16 apart.
7. Bottom bar (4.10).

### Folder detail
1. Nav: back icon button · centred title `title-3` with meta line "12 links · 2 days ago" · filter icon button (ref D).
2. Status chips: All · To read · In use · Done.
3. Type dropdown + view toggle row.
4. Link info cards (4.2) in 1 column, or the 2-column compact grid, or the list (4.3).
5. Bottom bar.

### All links
- Large tabs "Folders | All links" (4.8) at the top instead of the greeting; then search field, dropdown filters, grid. Same tile components.

### Search
- Search field focused at the top, "Recent" chip row, results grouped by folder with section headers (4.15) and link rows. Matching text highlighted with `--accent-soft` background.

---

## 6. Reference designs still needed

Ranked by how much they would change the build.

**Must have before v1 UI**
1. **Link detail** — a full view of one link: large preview, title, domain, note, status, folder, tags, open/share. No reference covers a detail page yet.
2. **Share sheet / share extension** — saving from another app (the main way students will add links). It's a small, cramped surface with its own rules.
3. **Onboarding** — 2–3 intro screens, sign-in, and "pick your first folders" (e.g. Assignments, Internships). Needs an illustration or motion style the current refs don't show.
4. **Empty states** — first launch, empty folder, no search results, offline. The spec above guesses at the style.
5. **Dark mode** — none of the references are dark. Needed for pastel tiles and the accent on dark.

**Should have**
6. **Settings / profile** — grouped list style, account, notifications, export, theme.
7. **Reminder flow** — the "review" screen after tapping the reminder card (swipe-to-keep/archive or a checklist). A swipe/stack interaction reference would help.
8. **Notifications** — push notification look and the in-app notification list.
9. **Folder create/edit** — name, colour, icon, maybe emoji.
10. **Search results with highlighting** and a no-results state.
11. **Error and loading states** — failed preview, offline banner, sync error.

**Nice to have**
12. **Tags UI** — if tags stay in v1 (the prototype has them).
13. **Widgets** (home-screen widget for "Still want these?").
14. **Tablet / large-screen layout.**
15. **App icon and splash screen.**
16. **Illustration style** — for onboarding and empty states, so it matches the pastel tiles.

---

## 7. Implementation notes

- Ship tokens as one theme object (`colors`, `type`, `space`, `radius`, `elevation`, `motion`) with light and dark variants. Components read only from tokens, never hex values.
- Build order: tokens → buttons, chips, icon button, search field → link info card (with the notch shape) and row → folder card (stack) → bottom sheet → add-link sheet → screens.
- Test the stacked card at 320, 375, 390 and 430 widths; tile offsets should be a percentage of card width.
- Minimum hit area 44×44. Text contrast ≥ 4.5:1 except large text on the accent (≥ 3:1).
- Support Dynamic Type up to XXL: folder card header grows, stack area stays 132 and clips more.
