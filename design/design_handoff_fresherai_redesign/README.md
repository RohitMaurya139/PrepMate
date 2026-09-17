# Handoff: FresherAI UI/UX redesign

## Overview

A full visual and structural redesign of the FresherAI frontend — ten product screens plus a
states board. The redesign replaces the current look (white page, stacked black glass cards,
9–11 px labels, violet/emerald/red semantic colours) with one editorial system: a paper ground,
a single deep-ink surface used sparingly for emphasis, gold applied as stroke rather than fill,
and hairline rules carrying the structure that cards and shadows used to carry.

Nothing about the API, the routing, the coin economy or the business logic changes. Every number,
label, price, cap and error path in these designs was taken from the existing code
(`backend/shared/pricing.js`, `services/resume/analysis/*`, `components/scorer/*`,
`components/resume/builder/*`, `pages/*`), so the redesign is a presentation change on top of the
system that already exists.

## About the design files

**The files in `designs/` are design references, not production code.** They are HTML prototypes
that show the intended look, layout, copy and behaviour. Do not copy their markup into the app.

The task is to **recreate these designs inside the existing frontend**: React 19 + Vite +
Tailwind v4, with `motion/react` for animation, `recharts` for charts,
`@monaco-editor/react` for the code editor, and the existing `apis/*` modules for data. Keep the
current component boundaries where they are sound (`Sidebar`, `Statbox`, `ScorerReport`,
`FixList`, `MatchResult`, `ModuleCard`, `Step1setup`, `Step2interview`, `Step3report`) and change
what they render, not what they do.

Each prototype is a single self-contained HTML file. Open one in a browser to see it; the
`_ds/` folder holds the stylesheet the prototypes read their tokens from, and `support.js` is the
harness that renders them. You do not need either in the app — `tokens.css` in this folder carries
every value you actually need.

## Fidelity

**High fidelity.** Colours, type sizes, weights, spacing, radii and copy are final. Recreate them
pixel-for-pixel using Tailwind classes and the tokens in `tokens.css`. Where a value in this
README and a value in the HTML disagree, the HTML is correct.

The one deliberately loose part is animation: the prototypes only animate the speaking indicator
and the transcript caret. Motion guidance is in **Interactions & behaviour** below.

---

## Design tokens

See `tokens.css` for the copy-pasteable version, including a Tailwind v4 `@theme` block.

### Colour

| Token | Value | Where it is used |
|---|---|---|
| paper | `#f3f2f2` | every working screen's background |
| surface | `#eae9e9` | tinted panels, skeleton blocks, image mats |
| text | `#201f1d` | body ink |
| ink | `#1a1918` | sidebar, icon rail, emphasis bands, the whole interview room |
| divider | `color-mix(in srgb, #201f1d 16%, transparent)` | every hairline rule and border on paper |
| accent | `#b68235` | strokes, rules, underlines, figures, ghost numerals |
| accent-200 | `#ffe3bf` | accent text and icons **on the ink ground** |
| accent-300 | `#facb8d` | accent labels on the ink ground |
| accent-400 | `#e1ad66` | accent borders on paper (chips, quote rules) |
| accent-500/600 | `#c28d41` / `#a06f24` | borders and pressed states |
| accent-700 | `#7d5411` | **accent text on paper** — `#b68235` is only 3:1, use 700 for body-size text |
| accent-800/900 | `#5a3b0a` / `#3a270d` | severity labels, deep chip text |

Paper-on-ink text uses `rgba(243,242,242,α)` with α of `.9 / .85 / .78 / .72 / .6 / .55 / .5 / .45`
by descending importance. Rules inside ink are `rgba(243,242,242,0.14–0.25)`. The accent tint on
ink is `rgba(182,130,53,0.12–0.14)`.

**There are no other colours.** No violet, emerald, amber, red, sky or yellow. Severity and status
are carried by ramp step plus a word (`High`, `Medium`, `Low`, `Completed`, `Unfinished`), never by
hue alone — remove the `BAND_COLOURS`, `difficultyColor`, `SEVERITY` and `FIT_STYLES` colour maps.

### Spacing

Scale: `4.6 · 9.2 · 13.8 · 18.4 · 22 · 27.6 · 36.8 · 46 · 64` px. Page padding is `36.8px` on
desktop, `13.8–18.4px` on phone. Section gaps are `36.8px`; gaps inside a section are `18.4px`;
gaps inside a component are `9.2–13.8px`.

### Radius

`2px` chips, video frames, inline marks · `4px` buttons, inputs, cards, panels, emphasis bands ·
`7px` phone frames · `50%` avatars. Nothing is more rounded than 7px. The old `rounded-xl`,
`rounded-2xl` and `rounded-[24px]` all go.

### Shadow

`--shadow-sm/md/lg` only, and only three uses in the whole redesign: the resume preview page, the
"most bought" billing card, and nothing else. Every `shadow-[0_8px_32px_rgba(0,0,0,0.18)]` in the
current code is deleted and replaced by a `1px` divider border.

### Type

Space Grotesk (display and interface headings) over IBM Plex Sans (body). Load both from Google
Fonts at weights 400/500/600:

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
```

| Role | Size | Weight | Line-height | Letter-spacing |
|---|---|---|---|---|
| Landing hero | 52–58 | 400 | 1.05 | -0.025em |
| Page title | 34–38 | 400 | 1.10 | -0.02em |
| Section heading | 22–26 | 600 | 1.20 | — |
| Card / entry title | 17–21 | 600 | 1.30 | — |
| Body | 15–16 | 400 | 1.75 | — |
| Body small | 13–14 | 400 | 1.70 | — |
| Meta | 12 | 400 | 1.55 | — |
| Label (uppercase) | 10–11 | 400 | 1.40 | 0.08–0.12em |
| Figure | 20–96 | 400 | 0.90 | -0.01em |
| Ghost numeral | 130–240 | 400 | 1.00 | — |

Rules: bold is never used — 600 is the ceiling, and display sizes set at 400. Every number that
stands as a figure or sits in a column gets `font-feature-settings: "tnum"`; running prose does
not. Body copy is justified with `hyphens: auto` at a comfortable measure (`max-width: 60–66ch`)
in the long-form columns (scorer verdict, report answers, roadmap intro, landing prose).

### Icons

**Lucide** (`lucide-react`), 1.5–1.6 stroke, 13–18 px in the interface. Replace every `react-icons`
import (`Fi*`, `Gi*`, `Fa*`, `Bs*`) — the current build mixes three icon families. Icons used:
`Mic`, `Video`, `Code`, `Clock`, `ArrowRight`, `ArrowLeft`, `Check`, `X`, `Plus`, `ChevronDown`,
`Download`, `Upload`, `FileText`, `Star`, `Target`, `Layers`, `BarChart3`, `Trash2`, `Pencil`,
`AlertCircle`, `AlertTriangle`, `PanelLeft`.

### The logo

Name unchanged. The hive glyph is replaced by a `26×26` square, `1px` accent border,
`2px` radius, containing a capital `F` in Space Grotesk at 15px in `accent-300` (on ink) or
`accent` (on paper), beside "FresherAI" at 16–17px/600. Nothing else changes about the brand.

---

## Screens / views

Every authenticated screen shares one shell. Build it once.

### Shell A — full sidebar (Dashboard only)

- `248px` fixed column, `#1a1918`, `position: sticky; top: 0; height: 100vh`, paper-coloured text.
- Header row: `18.4px` padding, `1px` bottom rule `rgba(243,242,242,0.12)`; logo lockup; a
  `PanelLeft` collapse button at 15px in `rgba(243,242,242,0.45)`.
- Primary action directly beneath: full-width outlined button, `accent-600` border,
  `rgba(182,130,53,0.12)` fill, `accent-200` text, 13px — "Start an interview".
- Nav is **grouped**, replacing the flat "Agents" list. Group labels are 10px/uppercase/`0.12em`
  in `rgba(243,242,242,0.38)`; items are 13px in `rgba(243,242,242,0.72)`, `7px 9.2px` padding,
  `4px` radius, hover `rgba(243,242,242,0.07)`, icon at 15px with an `11px` gap.
  - **Prepare** — Resume builder (`/resume`), Resume scorer (`/scorer`), JD match (`/jd-match`)
  - **Practice** — Mock interviews (`/interview`), Reports (`/interview/:id/report`)
  - **Grow** — Learning roadmap (`/roadmap`)
- Footer: `1px` top rule, then the account button — 30px circle with initials, name at 12px, and
  the coin balance at 11px in `accent-300` with `"tnum"`, plus a `ChevronDown`. **This is the only
  place the balance appears.** The standalone coin card is removed.

### Shell B — 64px icon rail (every other authenticated screen)

Same ink column at `64px`: logo square, a `24×1px` rule, then `34×34px` icon links with `4px`
radius at `rgba(243,242,242,0.6)`. The current page gets `accent-200` text, an `accent-600` border
and an `rgba(182,130,53,0.14)` fill, plus `aria-current="page"`. The account circle pins to the
bottom with `flex: 1` above it. Long documents get the width back this way.

---

### 1. Interview room — `/interview/:id`

**Purpose:** answer the current question out loud while the AI interviewer speaks.

The only screen that is entirely ink (`#1a1918`, paper text). It is a focus environment, so it has
no sidebar.

**Layout:** a column; header, then `grid-template-columns: minmax(0,400px) minmax(0,1fr)` filling
the remaining height.

**Header** (`13.8px 27.6px`, `1px` bottom rule): logo · `1px×20px` vertical rule · "Technical
interview" at 13px/`0.6` + the role in Space Grotesk 16px + a `Medium` chip (10px, uppercase,
`0.1em`, `accent-300` text, `accent-700` border, `2px` radius, `2px 7px` padding) · then, right
aligned, a `Clock` icon at 13px, the countdown as `01:08` in Space Grotesk 20px with `"tnum"`, the
word "left" at 11px, and an outlined "End session" button.

**Left column** (`1px` right rule, `27.6px` padding, `18.4px` gap):

- The interviewer video, `aspect-ratio: 4/3`, `object-fit: cover`, `2px` radius, `1px` border
  `rgba(243,242,242,0.18)`, and `filter: sepia(0.18) saturate(0.85) contrast(1.05)` — this is the
  design system's plate treatment on a dark ground. Source: the existing
  `src/assets/female-ai.mp4` / `male-ai.mp4`, chosen by `voiceGender` exactly as now.
- While the AI speaks, a badge sits inset `13.8px` from the bottom-left: `rgba(26,25,24,0.82)`
  background, `accent-700` border, three `2px` bars in `accent-300` animating
  `scaleY` on a `0.9s` loop with `0.15s` offsets, and the word "Speaking" at 11px/uppercase in
  `accent-200`. Render it on `isAIPlaying`.
- The interviewer's last line as the subtitle: 14px italic, `line-height 1.7`,
  `rgba(243,242,242,0.78)`, with a `1px` `accent-500` left rule and `13.8px` left padding.
  Replaces the centred grey subtitle box.
- Pinned to the bottom (`margin-top: auto`): the candidate row — 38px circle with initials, name at
  13px, "Camera off · mic live" at 11px — then three equal outlined buttons (Mic / Camera / Code) at
  12px with 15px icons. The active mic carries the accent tint; the others use
  `rgba(243,242,242,0.22)` borders. Keep `aria-pressed` and the existing toggle handlers.
- The user's camera feed, when on, replaces the candidate row's avatar with the mirrored
  `<video>` (`scale-x-[-1]`) in the same plate treatment.

**Right column** (`36.8px` padding, `overflow: hidden`):

- A ghost numeral of the question number: Space Grotesk `190px`, `accent` at `0.1` opacity,
  absolutely positioned `top: -18px; right: 27.6px`, `aria-hidden`.
- Kicker: "Question 3 of 6 · Operating systems" at 10px/uppercase/`0.1em` in `accent-300`, followed
  by a `1px` rule filling the row. This replaces the separate progress bar — the count is the
  progress.
- The question as an `h1`: **34px, weight 400**, `line-height 1.18`, `letter-spacing -0.015em`,
  `max-width: 760px`, `text-wrap: pretty`. It is the largest thing on the screen.
- The answer area, `flex: 1`, `min-height: 220px`: label row ("Your answer" at 11px/uppercase, and
  on the right a `6px` `accent-400` dot with "Transcribing as you speak · 84 words"), then the
  transcript in a `1px rgba(243,242,242,0.18)` box, `4px` radius, `18.4px 22px` padding,
  `rgba(243,242,242,0.04)` fill, text at 15px/`1.75` justified with `hyphens: auto`, ending in a
  `1px × 1.05em` `accent-300` caret blinking on a `1.05s` step.
  In the app this stays a `<textarea>` styled to match, so typing still works.
- **Code mode replaces the transcript in place** (no modal): same box, `rgba(0,0,0,0.28)` fill,
  a `38px` gutter of line numbers at `rgba(243,242,242,0.3)`, Monaco mounted at 12.5px with
  `line-height 1.85`, minimap off, `vs-dark`. Language tabs sit in the label row as a `1px`
  bordered group; the active tab has the accent tint and `accent-200` text. The footer reads
  "Your spoken answer is kept — the code is appended to it." beside an outlined
  "Add code to answer". Delete `CodeEditor.jsx`'s backdrop, `fixed inset` panel and
  `AnimatePresence`.
- Footer row (`1px` top rule): the `Ctrl`+`Enter` hint as two `1px`-bordered `2px`-radius keys at
  11px, then a ghost "Skip question" and the primary "Submit answer" with an `ArrowRight`.

### 2. Dashboard — `/dashboard`

**Purpose:** see where you stand and get back into an unfinished interview.

Shell A. Main column `max-width: 1180px`, `36.8px 36.8px 55px` padding.

- **Header** (`1px` bottom rule, `18.4px` padding-bottom): the date at 11px/uppercase in
  `accent-700`; `Good evening, Dev` at 38px/400/`-0.02em`; and on the right, right-aligned, a
  330px-max sentence naming the single most useful fact ("Your last interview scored 84. Two of the
  six skills still sit below 70 — efficiency and creativity."). Generate it from `stats` and the
  weakest two radar axes. The `👋` emoji goes.
- **Figures**: one bordered band, `grid-template-columns: repeat(auto-fit, minmax(148px, 1fr))`,
  `4px` radius, `color-mix(in srgb, var(--color-surface) 40%, transparent)` fill, each cell
  `18.4px 22px` with a `1px` right rule except the last. Label 11px/uppercase, figure Space
  Grotesk 34px with `"tnum"`, sub-line 12px. Interviews (9 · "6 completed · 3 unfinished"),
  Questions answered (47), Average score (`71/100`), Best result (`84/100` · "Up 26 since your
  first"). Four separate black cards become one band. `Statbox.jsx` becomes a cell, not a card.
- **Score trend**: section heading + hairline + right-aligned range, then a bordered figure at
  `22px 22px 13.8px`. Keep recharts, restyle: `1px` `rgba(32,31,29,0.12)` horizontal grid only,
  axis labels at 11px in `#201f1d` at 50%, technical as a `2px` solid `#b68235` line with `4px`
  dots ringed `2px` in paper, HR as a `2px` `5 4` dashed line in `#201f1d` at 55%, and the latest
  value labelled directly at the end of the line in `accent-700`. Legend above at 12px. Drop the
  `#3987e5`/`#d95926` palette and the dark card. Keep the "view as table" `<details>`.
- **Skill breakdown**: two bordered figures, `repeat(auto-fit, minmax(300px, 1fr))`. Radar grid is
  four `1px` concentric circles plus eight spokes in `rgba(32,31,29,0.10–0.12)`; the technical
  polygon is `1.6px` `#b68235` over a `rgba(182,130,53,0.12)` fill with `2.4px` dots; the HR
  polygon is the same geometry in `#201f1d` at 62%, `4 3` dashed, over a `rgba(32,31,29,0.07)`
  fill. Axis labels 9.5px. Caption above each: the type in Space Grotesk 17px/600 and the count at
  12px.
- **Interview history**: one bordered list, rows
  `grid-template-columns: minmax(0,1fr) auto auto auto` with `18.4px` gaps and `13.8px 18.4px`
  padding, `1px` rule between rows, hover `color-mix(in srgb, var(--color-surface) 55%, transparent)`.
  Role at 17px/600, meta at 12px ("Technical · Medium · 6 questions · 15 Sep"), status at
  11px/uppercase (`accent-700` for Completed, 50% ink for "Unfinished · 4 of 6"), score as Space
  Grotesk 22px right-aligned in a `56px` box with `/100` at 12px, and the action as an outlined
  button ("View report", or a primary "Resume" for an unfinished one). "See all nine" as a 12px
  link in the section heading row.

### 3. Resume scorer report — `/scorer`

**Purpose:** learn what to change and what each change is worth.

Shell B. Score first, then the ranked fixes.

- **Header** (`27.6px 36.8px 18.4px`, `1px` bottom rule): "Resume analysis · 16 September" at
  11px/uppercase in `accent-700`; the file name at 30px/400 with `overflow-wrap: anywhere`; a
  13px meta line ("Marked for Software Development Engineer · one page · 2 of 5 resumes kept");
  and the actions right-aligned — primary "Fix in builder", outlined "Match a job" and
  "Upload another".
- **Score band**: full-bleed `#1a1918`, `36.8px` padding, a `230px` ghost `84` in accent at `0.09`.
  Inside, `grid-template-columns: auto minmax(0,1fr)` with a `1px` right rule between:
  - left: "Score" at 10px/uppercase in `accent-300`, `84` in Space Grotesk **96px** with `/100` at
    26px/50%, the band name at 22px/600 in `accent-200`, and "Interview-ready starts at 85" at 12px.
  - right: the verdict at 16px/`1.75` at `max-width: 60ch`, then a `1px` top rule and two figures —
    "If you fix the top four → 91 (+7 marks)" and "Previous upload · 28 Aug → 76 (+8 since)" — each
    at 28px with `"tnum"` and the delta at 14px in `accent-300`.
  Replaces `ScoreHero`'s `ScoreRing`. Delete `ScoreRing.jsx` and `react-circular-progressbar`.
- **Body**: `grid-template-columns: minmax(0,1fr) minmax(0,320px)`, `36.8px` gap, `36.8px` padding,
  `max-width: 1280px`, `align-items: start`.
- **Fix list** (main column): heading + hairline + "+7 marks available" in `accent-700`, a 13px
  explanatory line, then an `<ol>` of `27.6px`-gapped items, each
  `grid-template-columns: 34px minmax(0,1fr)` with a `1px` top rule from the second item:
  - the rank as `01` in Space Grotesk 24px `accent` with `"tnum"`;
  - a chip row — severity (10px/uppercase; High gets `accent-500` border and `accent-800` text,
    Medium a divider border, Low a divider border at 55% ink), the gain in `accent-700`, and the
    category at 55% ink;
  - the title at 19px/600;
  - the quoted line as a `<blockquote>`: `11px 15px` padding, `2px` `accent-400` left rule,
    `color-mix(in srgb, var(--color-surface) 60%, transparent)` fill, 14px/`1.65`, with the
    offending words marked `text-decoration: underline wavy var(--color-accent-600)` and
    `text-underline-offset: 4px` (replaces the red wavy underline);
  - a `<dl>` of Why / How, terms at 13px/600/uppercase/`0.04em` at 65% ink, definitions at
    14px/`1.7`;
  - actions: primary "Rewrite with AI · 5 coins" and outlined "Go to this bullet".
  Then a `1px dashed` "Also noted" block at 12px/uppercase with 14px items.
- **Margin column** (sticky, `top: 27.6px`, `22px` gaps): three bordered panels at `18.4px` —
  *Marks by category* (seven rows: label 13px, `19/25` with `"tnum"`, and a `3px` meter, divider
  track, `accent` fill); *ATS checks* ("9 of 11 pass", rows `18px minmax(0,1fr)` with a `1px` top
  rule, a `Check` in `accent-700` for a pass and an `X` in `accent-800` with the row text in
  `accent-800` for a fail); *What's working* (statement plus the quoted evidence in italic at 60%
  ink). Replaces the violet meters and the green/red panels.

### 4. Landing page — `/`

Public, no shell. Sections in order:

1. **Sticky header** on ink: logo, three anchor links at 13px/`0.7`, and an outlined "Sign in" in
   `accent-200`.
2. **Hero** on ink, `64px 27.6px 73px`, `repeat(auto-fit, minmax(340px,1fr))` with a `46px` gap:
   left, a kicker at 11px/`0.14em` in `accent-300`, "Sit the interview before it counts." at
   58px/400/`1.05`, a 17px/`1.75` paragraph at `max-width: 48ch`, then the primary CTA at 15px with
   `11px 22px` padding beside "No card. 500 coins to start — enough for six interviews."; right, a
   working miniature of the interview room in a `1px`-bordered figure — question count and
   countdown in a ruled header, then `132px` of interviewer video beside the question at 22px and a
   slice of transcript. The current blurred `image.png` screenshot is dropped.
3. **How it works** on paper: four numbered steps as columns parted by `1px` rules, numerals at
   40px in `accent`, titles at 19px/600, body at 14px/`1.75`.
4. **Five tools** on `color-mix(in srgb, var(--color-surface) 45%, transparent)`: five `.card`-style
   bordered panels, `repeat(auto-fit, minmax(300px,1fr))`, each with a `34px` accent-bordered icon
   square, a title, a 14px body and a meta line naming the price.
5. **A marked answer**: two columns parted by a `1px` rule — the candidate's answer (justified,
   with the feedback beneath behind a `2px accent-400` rule) and the model answer.
6. **What things cost**: two tables, `1px` row rules, prices right-aligned with `"tnum"`, "Free"
   in `accent-700`.
7. **Sign-in close** on ink: a `220px` "FresherAI" ghost wordmark at `0.07`, a 40px/400 headline, a
   16px paragraph, the Google CTA, and the Firebase note at 12px.
8. **Footer** on ink at 12px/`0.55`.

### 5. Interview setup — `/interview`

Shell B, `max-width: 1120px`. Header: kicker, "Set the room" at 34px/400, and a 15px/`1.75`
paragraph at `max-width: 62ch`. Body: `minmax(0,1fr) minmax(0,340px)`, `36.8px` gap.

Form (left, `27.6px` gaps): target role as a `44px`-tall input at 16px with a 12px hint; interview
type and difficulty as `.seg` segmented controls (`1px` divider border, `4px` radius, `1px`
dividers between options, the checked option carrying `inset 0 0 0 1px var(--color-accent)` and
accent text); **length as three labelled radio cards** (`repeat(auto-fit, minmax(160px,1fr))`) each
naming the duration and the price — "6 questions / About 20 minutes · 50 coins" — with the
selected card carrying the accent border and inset ring; target company as an optional input; then,
behind a `1px` top rule, "Draw on my resume" as a heading with a 13px explanation and a `46×26px`
themed switch, plus the selected resume in a bordered row naming its score and a "Change" link.

Ticket (right, sticky): an ink panel with a `130px` ghost `06`, a `<dl>` restating role, type,
difficulty, questions and resume, then a `1px` rule and **the price — the only place it appears**:
"Cost / 50 coins" at 26px with "Balance 500 → 450" at 12px beneath, the primary "Begin interview",
and "Refunded in full if the interviewer fails to start." Below it, a bordered "Before you begin"
panel with three checked notes.

### 6. Interview report — `/interview/:id/report`

Shell B. An ink band, then paper.

**Band** (`36.8px`, `240px` ghost `84` at `0.09`): a breadcrumb row (back link, `1px` rule,
"Interview report · 15 September"), then `auto minmax(0,1fr)` parted by a `1px` rule — left, the
overall score at 96px with `/100` and "Your best of nine · previous best 79"; right, the role at
32px/400, four chips, the summary at 16px/`1.75` at `max-width: 62ch`, and three actions
(accent-tinted "Build a roadmap from this", outlined "Run it again" and "Download PDF").

**Paper** (`36.8px`, `max-width: 1160px`): three columns parted by nothing but space and a `1px`
bottom rule — *What went well* (checked list), *What to work on* (accent bullet marks),
*Do this next* (numbered). Then "Question by question": each answer is
`grid-template-columns: 52px minmax(0,1fr)` with a `1px` bottom rule, the rank at 26px in `accent`
above the per-answer score at 20px and the word "score" at 10px/uppercase; the question at
21px/600; **your answer and the model answer side by side** in `repeat(auto-fit, minmax(200px,1fr))`
parted by a `1px` left rule, both justified at 14px/`1.75` under 10px/uppercase labels (the model
answer's in `accent-700`); the four measures on one row between `1px` rules, each as a 12px label
plus a 16px figure with `"tnum"`; and the feedback behind a `2px accent-400` left rule.
Close with "Questions 4 to 6 scored 82, 79 and 90." beside a ghost "Show the remaining three".
The green/red/sky panels and the four black stat cards all go.

### 7. JD match — `/jd-match`

Shell B, `max-width: 1340px`. Header, then `minmax(0,5fr) minmax(0,7fr)` with a `36.8px` gap.

Left: a bordered resume picker (radio rows, the selected one tinted
`color-mix(in srgb, var(--color-accent) 8%, transparent)` with an `inset 2px 0 0` accent rule and a
themed dot), job title and company inputs, the description `<textarea>` at `min-height: 200px`, and
beneath it the character count beside **the free keyword result** — "Keyword check: 7 of 10 skills
present" with a `Check` in `accent-700`. Then the primary "Analyse this match · 10 coins" and
"Recent analyses" as a ruled list with the score and date right-aligned in `"tnum"`.

Right: an ink band with a `180px` ghost `76`, the match score at 72px, the verdict at 24px/600 in
`accent-200`, a 15px explanation and the resume it matched against. Then *Already there* / *Missing*
as two bordered panels of `.tag`s (`tag-accent` for present, `tag-outline` for missing — no green
and red), with an honest note under the missing list. Then *Why you fit* / *Gaps to close* as two
columns parted by a `1px` rule. Then *Bullets in the job's language* as a bordered panel of ruled
rows, each 14px with an outlined "Copy". Then *Before you apply* as a numbered list behind a `1px`
top rule, with two actions.

### 8. Roadmap builder — `/roadmap`

Shell B, `max-width: 1280px`. The bottom-docked chat bar is replaced by a margin panel.

Header: "Learning roadmap · generated 17 September", the title as "Software Development Engineer,
8 LPA" at 34px/400, and four chips (`21 weeks`, `8 modules`, `Beginner to intermediate`, and
`Built from your resume` with an accent border). Actions: "Generate another · 20 coins" and
"History".

Body: `minmax(0,1fr) minmax(0,300px)`. Left, a 15px/`1.8` justified intro at `max-width: 66ch`,
then the modules as an `<ol>` with a `1px` top rule and one `1px`-ruled row each:
`64px minmax(0,1fr) auto`, `18.4px 13.8px` padding, hover tint. The `64px` cell centres the
numeral at 24px in `accent` above the length ("2 weeks") at 11px with `"tnum"`; the middle holds the
title at 19px/600, a 14px/`1.7` description at `max-width: 60ch`, and outlined resource buttons
("Watch tutorial", "Redis documentation"); the right holds the difficulty as a chip — Easy on a
divider border, Medium `accent-400`/`accent-800`, Hard `accent-600`/`accent-900`. Accordions are
gone: the description is always visible. Right column: a bordered generator (role input, package
`<select>`, a resume switch behind rules, primary "Generate · 20 coins") and "Earlier roadmaps" as
a ruled list with a `Trash2` per row.

### 9. Resume builder — `/resume`

Shell B. Header (`13.8px 27.6px`, `1px` bottom rule): kicker, the draft name at 20px/600 beside an
outlined "Switch", then — pushed right — the save state ("Saved to your account · 4 seconds ago"
with a `Check` in `accent-700`), and the actions: outlined "Review · 5 coins", outlined "Tailor to
a job · 10 coins", primary "Download PDF".

Body: `display: flex; flex-wrap: wrap`, three panes that reflow rather than overlap —
nav `flex: 0 1 200px; min-width: 180px`, editor `flex: 1 1 400px; min-width: 0`,
preview `flex: 1 1 340px; min-width: 0`. Under about 1100px the preview wraps beneath, full width.

- **Nav** (`1px` right rule, `22px 13.8px`): "Sections" at 10px/uppercase, then rows at 13px with a
  `5px` status dot — filled `accent` for complete, `1px accent` ring for in progress, `1px` divider
  ring for not started. The current section carries the accent tint, `accent-800` text and an
  `inset 2px 0 0` accent rule. Then a ghost "Add section", and behind a `1px` rule the fit readout
  ("One page, 94% full. Two lines of room left.") above an outlined "Fit to one page".
- **Editor** (`27.6px`): the section name at 26px/400 with its help text at 13px and a status chip,
  behind a `1px` bottom rule. Each entry is a bordered panel: an "Entry 1 of 2" label with move and
  delete icon buttons, a `repeat(auto-fit, minmax(190px,1fr))` field grid, then the bullets — each a
  `<textarea>` behind an accent `·`, with its writing check beneath at 11px (`accent-700` when it
  passes, `accent-800` with an `AlertCircle` when it does not) and a "Rewrite · 2 coins" action.
  An accepted suggestion appears in an `accent-400` bordered panel tinted
  `color-mix(in srgb, var(--color-accent) 6%, transparent)`: a 10px/uppercase "Suggested · add
  impact" label, the rewrite at 14px with `[X]` placeholders marked
  `border-bottom: 1px dashed var(--color-accent-600)`, a 12px note that the model will not invent a
  number, and "Use this" / "Try shorter" / "Discard". Collapsed entries are a single bordered row
  with an "Edit" button.
- **Preview** (`1px` left rule, `22px`, `color-mix(in srgb, var(--color-surface) 35%, transparent)`):
  a label row with the template `.seg`, then the page itself — **white, not paper**,
  `aspect-ratio: 1/1.414`, `1px` divider border, `--shadow-md`, `22px` padding, and Times New Roman
  throughout, because it is a printed artefact and must not inherit the app's typeface. The flagged
  bullet is highlighted `color-mix(in srgb, #b68235 16%, transparent)`. Keep
  `templates/resume.css` exactly as it is. Below: "Customise" and "Download Word", the page count,
  and behind a `1px` rule the writing checks as a 12px list.

### 10. Coins and billing — `/billing`

Shell B, `max-width: 1000px`. Arrived at from a failed action, so it opens with the reason.

- **Notice**: `1px accent-500` border with a `3px accent` left rule, `4px` radius,
  `color-mix(in srgb, var(--color-accent) 7%, transparent)` fill, an `AlertCircle` in
  `accent-700`, the headline "Not enough coins for that interview" at 17px/600, a 14px explanation
  naming the exact shortfall and confirming nothing was charged, and a "Back to setup" link.
- **Balance**: an ink panel, `auto minmax(0,1fr)` parted by a `1px` rule, a `170px` ghost of the
  balance at `0.1`, the balance at 64px with "coins" beneath, and beside it "Coins pay for the AI
  work, and nothing else" at 28px/400 with a 15px paragraph naming what is free.
- **Top up**: two bordered cards, `repeat(auto-fit, minmax(280px,1fr))`. The free grant is disabled
  (`opacity: 0.45` via the `:disabled` rule) with "Already claimed". Starter carries an `accent`
  border, `--shadow-sm`, a "Most bought" label notched into the top rule
  (`top: -10px`, paper background, `0 6px` padding), `₹199` at 26px with `"tnum"`, four checked
  features and the primary "Buy 300 coins".
- **Price list**: a full table — `1px solid var(--color-text)` under the header row, `1px` divider
  rules between rows, headers at 13px/600/uppercase/`0.04em`, coins right-aligned with `"tnum"`,
  "Free" in `accent-700`. Take the values from `GET /api/billing/plans`, never from the client.
- **Ledger**: date, description, delta. A refund shows as `+50` in `accent-700` with the reason
  appended ("· refunded, model timed out"), which the sweep already produces.

### 11. States and mobile (reference board)

Not a route — a board of the states to build, at `States and Mobile.dc.html`:
empty (dashboard, scorer, roadmap), loading (dashboard skeleton, scorer progress), error
(interview-room rate limit, dashboard partial failure), out of coins (setup confirm), and the three
phone layouts at `390px`. Details below.

---

## Interactions & behaviour

**Preserve every existing handler.** The redesign changes markup and classes, not logic: session
auth, `x-user-id` at the gateway, the answer lock and `questionIndex` recovery, the speculative
charge and refund, the draft `409 DRAFT_CONFLICT` prompt, the pending-payment retry, the library's
five-resume cap, the free keyword preview, and every `apis/*` call stay as they are.

### Motion

Fast and small. `150–250ms`, `ease-out`, and only `opacity` and `transform`.

| Element | Behaviour |
|---|---|
| Buttons | `background` tint on hover from the accent ramp; no scale |
| List rows | background tint on hover only |
| Speaking bars | three bars, `scaleY 0.35 → 1`, `0.9s` `ease-in-out` infinite, `0.15s` offsets |
| Transcript caret | `opacity` step at `1.05s` |
| Question change | fade + `translateY(6px)` in, `200ms` |
| Code mode | cross-fade `180ms`; no slide, no backdrop |
| Section reveal | none. The current `whileInView` stagger and `whileHover={{y:-4}}` card lifts are removed |
| Skeletons | `opacity 0.5 → 1 → 0.5`, `1.6s` `ease-in-out` infinite |

Respect `prefers-reduced-motion`: keep the caret and bars but drop the transitions.

### Loading

- **Dashboard**: a skeleton that holds the real shape — a `13px` title block, a `30px` heading
  block, the four-cell band with label and figure blocks, a `1px` rule, then a `150px` chart block,
  all in `--color-surface` with the shimmer above.
- **Scorer analysis** (up to a minute, so name the steps): an ink panel with a `2px` progress rule
  in `accent` over `rgba(243,242,242,0.18)`, then a four-item checklist — read the PDF, ran the
  eleven checks, rating impact, adding up the marks — with completed items checked in `accent-300`,
  the current one in `accent-200` and the rest at `0.45`. Footer: "Your 10 coins are already held
  and will be refunded if this fails."
- **Buttons**: label swaps to the progressive form ("Submitting…", "Re-scoring…", "Analysing…")
  and the button goes `disabled`. No spinner glyph.

### Empty

Each names what is missing, why, and the one action that fixes it.

- **Dashboard**: a `00` ghost numeral at `0.25`, "No interviews yet", a 44ch explanation that gives
  the cost and the duration, and "Set up an interview".
- **Scorer**: "Add a resume to score it", a note that adding is free and only the report costs 10
  coins, and a `1px dashed` drop zone with an `Upload` icon, "Drop a PDF here, or choose a file",
  and "Text is read on upload · scanned pages cannot be marked".
- **Roadmap**: "Name a role and a package", an explanation, and three outlined role shortcuts.

### Error

- **Interview room, rate-limited**: an accent-bordered notice on ink — "The marker is busy — your
  answer is safe", then the fact that the transcript is kept, the countdown is paused, and no
  double charge happened, with "Submit again" and "Copy my answer". Drives the existing
  `isRateLimited` / `recoverTurn` paths.
- **Partial read failure**: a panel with an `AlertTriangle` in `accent-700` — "Your interview
  history did not load", a line saying the rest of the page is current and nothing was lost, then
  "Try again" and "Reload the page".
- **Out of coins**: in place at the confirm step — the cost, then the shortfall behind a `2px
  accent` left rule ("You have 20. Nothing has been charged, and these settings are kept while you
  top up."), a primary top-up link and a cheaper alternative ("Use 3 questions · 30 coins").
  Triggered by `isInsufficientCoins`.

### Responsive

Breakpoints: `< 768px` phone, `768–1100px` tablet, `> 1100px` desktop.

- **Sidebar → bottom bar** on phone: five items (Home, Resume, Practise, Match, Learn) on
  `#1a1918`, `9.2px` vertical padding, an 18px icon over a 9px label, the current item in
  `accent-300`. Not a drawer.
- **Columns stack**: every `minmax(0,1fr) minmax(0,Npx)` pair becomes one column. The scorer's
  margin panels move below the fix list; the builder's preview wraps under the editor; the JD
  report follows the form.
- **Interview room** puts the question first: a ruled header with the count and countdown, then a
  `56px` interviewer thumbnail in a row with the speaking state and the candidate avatar, then the
  question at 25px, then the transcript, then a pinned footer of three `44px` controls above a
  `48px` "Submit answer".
- **Tables** (billing price list, ledger) become ruled two-line rows; nothing scrolls sideways.
- **Hit targets** are `44px` minimum on phone. Page padding drops to `13.8px`; body text never
  goes below 13px.

## State management

No new state. Existing state that the redesign relies on:

| Screen | State it reads |
|---|---|
| Interview room | `question`, `currentIndex`, `answer`, `timeLeft`, `isAIPlaying`, `micOn`, `cameraOn`, `codeOpen`, `subtitle`, `loading`, `error`, `notice`, `feedback` |
| Dashboard | `overview.stats`, `.technicalData`, `.hrData`, `.interviews`, `.trend`, `loaded`, `error` |
| Scorer | `library.items`, `selectedId`, `report`, `notice`, `detail`, `switching`, `actionError` |
| Setup | `role`, `type`, `difficulty`, `questionCount`, `company`, `useResume`, `file`, `uploading`, `starting`, `error` |
| JD match | `chosenId`, `jobDescription`, `jobTitle`, `company`, `preview`, `askingKey`, `match`, `history`, `loading`, `error` |
| Roadmap | `roadmap`, `role`, `targetPackage`, `useResume`, `history`, `pendingDelete`, `deleting`, `loading`, `error` |
| Builder | the `useResumeDraft` model, `settings`, `useAiAssist` suggestions, `useFitToPage`, `usePageCount` |
| Billing | `pending`, `processing`, `error`, `notice`, `pricing` |

Two small additions the redesign implies, both derived rather than fetched:

1. The dashboard's one-sentence summary — compute from `stats` and the two lowest radar axes.
2. The section status dot in the builder nav — the builder model already knows
   `complete / partial / empty` (`STATUS_TEXT` in `sectionMeta.js`).

## Assets

| Asset | Where it comes from |
|---|---|
| `designs/assets/female-ai.mp4` | your repo, `frontend/src/assets/female-ai.mp4` — unchanged |
| `male-ai.mp4` | your repo — unchanged, still selected by `voiceGender` |
| `frontend/src/assets/image.png` | **no longer used**; the landing hero is a live miniature of the room |
| Fonts | Space Grotesk + IBM Plex Sans, Google Fonts, weights 400/500/600 |
| Icons | `lucide-react`; replaces `react-icons` |

No new binary assets. Nothing in the designs is an image that needs producing — the ghost numerals,
charts, meters and radars are all type and SVG.

## Dependencies

Add: `lucide-react`.
Remove once the redesign lands: `react-icons`, `react-circular-progressbar`.
Keep: `motion`, `recharts`, `@monaco-editor/react`, `@reduxjs/toolkit`, `axios`, `firebase`.

## Files

Design prototypes, in build order:

| File | Screen |
|---|---|
| `designs/Index.dc.html` | contents page and the rationale for each change |
| `designs/Interview Room.dc.html` | the interview room |
| `designs/Dashboard.dc.html` | the dashboard |
| `designs/Scorer Report.dc.html` | the scorer report |
| `designs/Landing.dc.html` | the landing page |
| `designs/Interview Setup.dc.html` | interview setup |
| `designs/Interview Report.dc.html` | the interview report |
| `designs/JD Match.dc.html` | JD match |
| `designs/Roadmap.dc.html` | the roadmap builder |
| `designs/Resume Builder.dc.html` | the resume builder |
| `designs/Billing.dc.html` | coins and billing |
| `designs/States and Mobile.dc.html` | empty, loading, error, out-of-coins, and the three phone layouts |

`designs/_ds/` holds the stylesheet the prototypes read their tokens from, and `designs/support.js`
is the harness that renders them — both are needed only to open the prototypes, not to build the app.

`tokens.css` in this folder is the one file worth copying into the project.

Source files each screen replaces:

| Screen | Files in your repo |
|---|---|
| Shell | `src/components/Sidebar.jsx` |
| Interview room | `src/components/interview/Step2interview.jsx`, `CodeEditor.jsx`, `Timer.jsx`, `src/pages/InterviewPage.jsx` |
| Dashboard | `src/pages/Dashboard.jsx`, `src/components/Statbox.jsx`, `InterviewGraph.jsx`, `dashboard/ScoreTrend.jsx`, `dashboard/InterviewHistory.jsx` |
| Scorer report | `src/pages/Scorer.jsx`, `src/components/scorer/*` (`ScorerReport`, `ScoreHero`, `CategoryMarks`, `AtsChecks`, `FixList`, `Rewrites`, `ParsedProfile`, `RoleSkills`, `UploadPanel`, `UnscoredResume`) |
| Landing | `src/pages/Home.jsx`, `src/components/LoginModel.jsx` |
| Interview setup | `src/components/interview/Step1setup.jsx`, `src/pages/InterviewStart.jsx` |
| Interview report | `src/components/interview/Step3report.jsx`, `src/pages/InterviewReport.jsx` |
| JD match | `src/pages/JdMatch.jsx`, `src/components/jdMatch/MatchResult.jsx`, `resumeLibrary/ResumePicker.jsx` |
| Roadmap | `src/pages/Roadmap.jsx`, `src/components/roadmap/RoadmapResult.jsx`, `ModuleCard.jsx` |
| Resume builder | `src/pages/ResumeBuilder.jsx`, `src/components/resume/builder/*` |
| Billing | `src/pages/Billing.jsx`, `src/components/PricingCard.jsx` |
| Tokens | `src/index.css` (add `tokens.css`, delete the white-on-white `body` colour and the dark scrollbar rules) |

One current bug worth fixing while you are in there: `src/index.css` sets `body { color: white }`
on a `#fbfafc` background, and every screen overrides it locally. The redesign sets
`color: var(--color-text)` on paper and `#f3f2f2` only inside ink surfaces.
