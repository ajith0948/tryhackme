---
name: BriefReady
description: A typeset review sheet for a client's request. Ink on warm paper, hairlines, and three labels.
colors:
  ink: "#171717"
  ink-soft: "#4d4b47"
  muted-foreground: "#63605a"
  input: "#8f8b83"
  hairline: "#e7e4de"
  paper: "#faf9f7"
  panel: "#f4f2ee"
  brand-soft: "#f1efea"
  card: "#ffffff"
  brand: "#016a71"
  teal-wash: "#e5f0f0"
  confirmed: "#24703a"
  confirmed-bg: "#e9f3eb"
  unclear: "#865600"
  unclear-bg: "#f9f0dd"
  missing: "#5c5a55"
  missing-bg: "#efede8"
  destructive: "#b42318"
typography:
  display: { fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif", fontSize: "clamp(2.2rem, 5vw, 3.75rem)", fontWeight: 500, lineHeight: 1.1, letterSpacing: "-0.04em" }
  headline: { fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif", fontSize: "2.6rem", fontWeight: 500, lineHeight: 1.25, letterSpacing: "-0.045em" }
  section: { fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif", fontSize: "1.875rem", fontWeight: 500, lineHeight: 1.2, letterSpacing: "-0.03em" }
  title: { fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif", fontSize: "1.25rem", fontWeight: 500, lineHeight: 1.25, letterSpacing: "-0.035em" }
  item: { fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif", fontSize: "0.95rem", fontWeight: 500, lineHeight: 1.25, letterSpacing: "-0.01em" }
  quote: { fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif", fontSize: "15px", fontWeight: 400, lineHeight: 1.625 }
  body: { fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif", fontSize: "1rem", fontWeight: 400, lineHeight: 1.75 }
  ui: { fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif", fontSize: "0.875rem", fontWeight: 400, lineHeight: 1.5 }
  data: { fontFamily: "Geist Mono, ui-monospace, monospace", fontSize: "0.75rem", fontWeight: 400, lineHeight: 1.5, fontFeature: "tnum" }
rounded:
  sm: "3.6px"
  md: "4.8px"
  lg: "6px"
  xl: "8.4px"
  2xl: "10.8px"
  full: "9999px"
spacing:
  hair: "1px"
  row-x: "16px"
  row-x-wide: "20px"
  row-y: "16px"
  sheet-pad: "20px"
  touch: "44px"
  sidebar: "272px"
  app-column: "48rem"
  site-column: "72rem"
components:
  button-primary: { backgroundColor: "{colors.ink}", textColor: "{colors.card}", rounded: "{rounded.lg}", padding: "0 16px", height: "{spacing.touch}", typography: "{typography.ui}" }
  button-primary-hover: { backgroundColor: "{colors.ink-soft}", textColor: "{colors.card}" }
  button-secondary: { backgroundColor: "{colors.card}", textColor: "{colors.ink}", rounded: "{rounded.lg}", padding: "0 16px", height: "{spacing.touch}" }
  button-secondary-hover: { backgroundColor: "{colors.paper}" }
  button-quiet: { backgroundColor: "transparent", textColor: "{colors.ink-soft}", rounded: "{rounded.lg}", padding: "0 16px", height: "{spacing.touch}" }
  button-quiet-hover: { backgroundColor: "{colors.panel}", textColor: "{colors.ink}" }
  input: { backgroundColor: "{colors.card}", textColor: "{colors.ink}", rounded: "{rounded.lg}", padding: "0 12px", height: "{spacing.touch}" }
  sheet: { backgroundColor: "{colors.card}", textColor: "{colors.ink}", rounded: "{rounded.xl}", padding: "{spacing.sheet-pad}" }
  composer: { backgroundColor: "{colors.card}", textColor: "{colors.ink}", rounded: "{rounded.2xl}", padding: "20px" }
  tab: { backgroundColor: "transparent", textColor: "{colors.muted-foreground}", rounded: "{rounded.lg}", height: "{spacing.touch}" }
  tab-active: { textColor: "{colors.brand}" }
  chat-item-current: { backgroundColor: "{colors.teal-wash}", textColor: "{colors.brand}", rounded: "{rounded.lg}" }
  chip-confirmed: { backgroundColor: "{colors.confirmed-bg}", textColor: "{colors.confirmed}", rounded: "{rounded.md}", padding: "2px 8px" }
  chip-unclear: { backgroundColor: "{colors.unclear-bg}", textColor: "{colors.unclear}", rounded: "{rounded.md}", padding: "2px 8px" }
  chip-missing: { backgroundColor: "{colors.missing-bg}", textColor: "{colors.missing}", rounded: "{rounded.md}", padding: "2px 8px" }
  client-bubble: { backgroundColor: "{colors.brand-soft}", textColor: "{colors.ink}", rounded: "{rounded.2xl}", padding: "16px 20px" }
---

# Design System: BriefReady

## Overview

**Creative North Star: "The Typeset Review Sheet"**

The client's words are the evidence. Every screen reads like a proofed page: ink on warm paper, thin hairlines, and quotes set as text. The three labels (Confirmed, Unclear, Missing) are the only strong colour. Everything else stays quiet so the labels carry the meaning.

The app (/app, /login) is a tool. It is dense, calm and narrow: one 48rem column beside a tinted sidebar. The landing page (/) persuades with the same materials at a larger scale. It uses one ink band for the closing call, and nothing louder.

This world refuses the default SaaS look. There are no blue buttons, no soft shadow cards and no gradient washes. Depth is a hairline ring. Grouping is a hairline divider.

**Key Characteristics:**
- Warm paper canvas, white sheets, ink text and ink buttons.
- One deep teal for what is active, selected or focused, and for the logo.
- Three status pairs: a pale wash with dark text, always with an icon and a word.
- Geist Sans at weight 400 and 500 only. Geist Mono only for data.
- Lists are one sheet split by hairlines, not stacks of cards.

## Colors

Warm neutrals and ink do the work. Teal marks state. The labels mark meaning.

### Primary
- **Deep Teal** (brand): The active tab underline and text, the current chat, the focus ring, the text caret, the selection tint, and the logo tile. It never fills a button.
- **Teal Wash** (teal-wash): The background of the current chat, a hovered quote, and the "working" notice.

### Neutral
- **Ink** (ink): Body text, headings, and every filled button. White on ink is 17.9:1.
- **Soft Ink** (ink-soft): The hover state of ink buttons, secondary text on the landing page, and the "Still to ask" lines.
- **Muted Ink** (muted-foreground): Reasons, captions, counts and quiet labels. It is 5.9:1 on paper.
- **Field Stroke** (input): Input borders, used at 70% opacity, and dashed empty states at 50%.
- **Hairline** (hairline): Every divider, border and sheet seam.
- **Paper** (paper): The page canvas, answered rows, and the hover on white buttons.
- **Panel** (panel): The sidebar, count badges, and the hover on edit rows.
- **Warm Wash** (brand-soft): Despite its name, a warm neutral. The client's message bubble, list-row hover, and tips.
- **Sheet White** (card): White surfaces that hold content.

### Status
- **Confirmed** (confirmed on confirmed-bg): The client said it clearly.
- **Unclear** (unclear on unclear-bg): The client said it, but it reads two ways. Also used for notices.
- **Missing** (missing on missing-bg): The project needs it and the client never said it.
- **Destructive** (destructive): Errors and delete only. Used as text, or as a wash at 10%.

### Named Rules
**The Three Voices Rule.** The labels are the only saturated colour on a screen. Teal is a state, not a voice.

**The Never Alone Rule.** A label colour always comes with its icon and its word.

**The Ink Button Rule.** Filled buttons are ink. Teal never fills a button.

## Typography

**Body Font:** Geist (with ui-sans-serif, system-ui)
**Data Font:** Geist Mono (with ui-monospace)

**Character:** One neutral sans, set tight like a printed sheet. The mono face appears only where a number or code is the content.

### Hierarchy
- **Display** (500, clamp 2.2rem to 3.75rem, 1.1): The landing hero only.
- **Headline** (500, 1.9rem on phones, 2.6rem from 640px, -0.045em): The app's opening question.
- **Section** (500, 1.875rem, -0.03em): Landing section titles. 1.5rem for the smaller "Your words" title.
- **Title** (500, 1.25rem, -0.035em): The verdict sheet title. The login title is 1.4rem.
- **Item** (500, 0.95rem, -0.01em to -0.02em): Point titles, group headings, panel headings.
- **Quote** (400, 15px, 1.625): The client's words, in ink, with a hanging opening mark.
- **Body** (400, 1rem, 1.75): Long text, the composer, the client bubble.
- **UI** (400 or 500, 0.875rem): Buttons, reasons, captions, menus. This is the main app size.
- **Data** (Geist Mono, 0.75rem, tabular figures): Counts, character limits, step marks, category stamps, question numbers.

### Named Rules
**The Two Weights Rule.** Only 400 and 500. Hierarchy comes from size and tracking, not bold.

**The Mono Is Data Rule.** Geist Mono is for counts, limits, receipts, stamps and step numbers. Never for headings or labels.

**The Hanging Quote Rule.** Quotes are set in ink with the opening mark hung left (-0.4em indent). They are never boxed, tinted or italic.

## Layout

The app is a sticky 272px tinted sidebar plus one centred column (48rem). Under 768px the sidebar becomes a drawer and a sticky top bar appears. The column has 16px side padding and 32px to 48px top padding.

The landing page uses a 72rem column with 80px to 112px between sections. The hero is two columns from 1024px. Two-part sections split one third to two thirds from 768px.

List rows use 16px padding, widening to 20px across from 640px. Every tap target is at least 44px tall. The result tabs stick to the top on a 95% paper bar with blur. The action bar sticks to the bottom and fades into the paper canvas over 12px.

## Elevation & Depth

Depth is a hairline ring, not a shadow. A sheet sits on paper with a 1px ring at 7% ink and a 1px soft line underneath. The lift state adds a slightly stronger ring and a 2px blur. It is a response to hover, plus two raised surfaces: the landing sample sheet and the mobile drawer.

### Shadow Vocabulary
- **Panel** (shadow-panel): Every resting sheet, white button and composer.
- **Lift** (shadow-lift): Hover on white buttons and chat actions; the landing sample sheet; the mobile drawer.
- **Focus halo** (a 1px teal ring plus a 4px teal halo at 12%): The composer when its field has focus.

### Named Rules
**The Hairline Ring Rule.** Use a ring, not a drop shadow. Never add a shadow larger than the lift token.

## Shapes

Corners are small and close together. The base radius is 6px. Buttons, inputs, tabs and list items use it. Sheets use 8.4px. The composer, the client bubble and the landing sample sheet use 10.8px. Chips use 4.8px.

The client bubble has one tight corner (3.6px) toward the sender, like a message. Full circles are only for label icon discs, the avatar, unread dots, and the chat-person picker.

## Components

### Buttons
- **Shape:** Gently squared (6px), at least 44px tall.
- **Primary:** Ink fill, white 14px medium text. Hover turns soft ink. On the ink band, the primary is white with ink text.
- **Secondary:** White with the panel ring. Hover goes to paper with the lift ring.
- **Quiet:** No fill, soft ink text. Hover gets the panel tint.
- **Text link:** Ink text with a 30% ink underline at 4px offset. Hover makes the underline solid.
- **Focus:** A 2px teal ring, or a 4px teal halo at 30% on primary actions.
- **Done state:** A copy button turns confirmed green with white text after copying.

### Status chips
- **Style:** The status wash with dark status text, 4.8px corners, 12px medium text.
- **Counts:** Group counts are mono numbers in the same chip.

### Sheets and lists
- **Corner Style:** 8.4px.
- **Background:** White on paper, with the panel ring.
- **Lists:** One sheet split by hairlines. Rows never become separate cards.
- **Empty and "you proposed" states:** A dashed border at 50% field stroke, no ring.

### Inputs
- **Style:** White, 6px corners, a 1px border at 70% field stroke, 16px text.
- **Focus:** The border turns teal with a 3px teal ring at 20%.
- **Caret:** Teal.

### Navigation
- **Result tabs:** Muted text on a hairline rule. The active tab turns teal and a 2px teal line grows from the centre.
- **Chat list:** The current chat is teal text on teal wash. Hover is warm wash.
- **Site header:** Sticky, 64px, paper at 90% with blur, a hairline under it.

### Point row (signature)
A circular label disc with its icon, then the item title and a mono category stamp. Below sit the hanging quote in ink and the reason in muted ink. A quote that is highlighted in the message is a button. Hover tints it teal wash, and clicking it flashes the matching highlight.

### Message highlights
Confirmed quotes get the confirmed wash with a solid underline. Unclear quotes get the unclear wash with a dotted underline.

## Do's and Don'ts

### Do:
- **Do** fill buttons with ink and keep teal for active, selected and focused things.
- **Do** put lists in one white sheet split by hairlines.
- **Do** pair every label colour with its icon and word.
- **Do** set the client's words in ink with a hanging opening mark.
- **Do** use Geist Mono only for counts, limits, receipts, stamps and step marks.
- **Do** keep every tap target at least 44px tall.
- **Do** honour reduced motion. Animations are short fades and a small pop.

### Don't:
- **Don't** use blue buttons, soft drop shadows or gradient washes.
- **Don't** box or tint a quote.
- **Don't** add eyebrows or uppercase tracked labels above headings.
- **Don't** mark a row with a one-sided coloured bar.
- **Don't** use weights above 500.
- **Don't** add a fourth strong colour.
