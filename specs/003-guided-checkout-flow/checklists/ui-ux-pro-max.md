# UI/UX Pro Max Pre-Delivery Checklist: Guided Checkout Flow

**Source**: `.claude/skills/ui-ux-pro-max/references/pro-rules.md` (canonical checklist) and `quick-reference.md` §1–§3
**Checked**: 2026-12-21 on the dev build (Chromium), light and dark

## Process
- [x] Reviewed Quick Reference §1–§3 (Accessibility, Touch & Interaction, Performance) and §8–§9 (Forms, Navigation) as the final pass
- [x] Tested at 375 px, 390 px, 320 px and landscape (844 × 390): no horizontal scroll (`e2e` + manual script)
- [x] Reduced motion (all axe runs) and 200% text size at 375 px: no horizontal scroll; rows wrap their value under the label
- [x] Dark-mode contrast checked independently (axe, every screen, 390 and 1280 px)
- [x] Touch targets ≥ 44 px; sticky bars never cover the focused field (`e2e`: "sticky bars never cover the focused field")

## Visual Quality
- [x] No emoji used as icons (SVG chevron, checkmark, error icon; plan screen text marks only)
- [x] One icon style (2–2.6 px rounded strokes)
- [x] Pressed states don't shift layout (background highlight; primary button `scale(0.98)` via transform)
- [x] Semantic color tokens (`grouped`, `surface`, `label`, `secondary`, `separator`, `tint`, `danger`) used across screens

## Interaction
- [x] Every tappable element gives pressed feedback within ~150 ms
- [x] Disabled state only while a request is in flight (Continue stays enabled per the skill's `submit-not-pre-disabled`)
- [x] Focus order follows visual order; new screens move focus to the title; Continue with errors focuses the first invalid field
- [x] No gestures needed; everything has a visible button

## Light/Dark Mode
- [x] Primary and secondary text ≥ 4.5:1 in both modes (axe color-contrast passes)
- [x] Separators and states visible in both modes
- [x] Dialog backdrop at 45% black isolates the confirmation in both modes

## Layout
- [x] Safe areas respected by the top bar and the bottom button bar
- [x] Scroll content padded clear of sticky bars (`scroll-padding`)
- [x] Content width capped at 42 rem on large screens; 16 px gutters on phones
- [x] 4/8 px spacing rhythm

## Accessibility
- [x] Decorative icons are `aria-hidden`
- [x] Every field has a visible label; errors are text + icon, tied with `aria-invalid` / `aria-describedby`
- [x] Color is never the only signal (error icon + message; checkmarks for selection)
- [x] Errors appear only after leaving a filled field or tapping Continue, and clear as soon as fixed
- [x] Destructive "Start a new purchase" asks first (native `<dialog>`: focus trap, Escape closes); item removal has Undo
- [x] Slow or failed requests stop after 15 s with a message and Try again
- n/a Authentication, carousels, drag interactions (none in this flow)

## Not covered
- Real iOS/Android devices (checked in Chromium emulation only).
