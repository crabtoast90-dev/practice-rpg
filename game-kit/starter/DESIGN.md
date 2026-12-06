# Design language: {{GAME NAME}}

How every UI screen looks. **Build every screen from this file and `src/theme.css`; change the look there, never per screen.** The values below are the same ones as in `src/theme.css` (`npm run check` fails if they differ). The setup session fills this in from the user's reference (images or a named game) and shows one sample screen for a look score before any other UI is built.

**Reference:** {{named reference game or image files this look was taken from, and what was taken: e.g. "Hades menus: dark panels, gold lines"}}

| Colors | Variable | Hex |
|---|---|---|
| Background | `--color-bg` | #111522 |
| Background glow (start screen) | `--color-bg-glow` | #2b3256 |
| Panel | `--color-panel` | #0a0c18c7 |
| Text | `--color-text` | #f2ead8 |
| Accent (titles, hover, primary button) | `--color-accent` | #f4d58d |
| Line (panel and button borders) | `--color-line` | #c79a4a |
| Good (HP, success) | `--color-good` | #4fbf63 |
| Bad (damage, errors) | `--color-bad` | #e0584a |
| Bar track | `--color-track` | #2a1a1a |
| Title shadow | `--color-shadow` | #4a2c10 |
| Text on accent | `--color-on-accent` | #1a1408 |
| Dim behind windows | `--color-scrim` | #05060ccc |

| Fonts | Variable | Value |
|---|---|---|
| UI | `--font-ui` | system-ui, sans-serif |
| Titles | `--font-title` | Georgia, serif |
| Numbers / debug | `--font-mono` | ui-monospace, monospace |
| Small / body / heading | `--size-small` `--size-body` `--size-heading` | 12px / 15px / 26px |
| Result / title | `--size-result` `--size-title` | 34px / 44px |

| Spacing and shape | Variable | Value |
|---|---|---|
| Spacing steps | `--space-1` `--space-2` `--space-3` `--space-4` `--space-5` | 4px / 8px / 12px / 16px / 24px |
| Corner radius | `--radius` `--radius-lg` | 6px / 10px |
| Line width | `--line-width` `--line-width-strong` | 1px / 2px |

| Motion (UI only) | Variable | Value |
|---|---|---|
| Fast (hover, press) | `--dur-fast` | 120ms |
| Medium (bars, windows) | `--dur-medium` | 240ms |
| Easing | `--ease` | cubic-bezier(0.2, 0.8, 0.2, 1) |

**Panels:** `.panel`: panel color, 1px line, `--radius`, `--space-2` / `--space-3` padding.
**Buttons:** `.btn`: a panel with text; hover turns the border accent. `.btn.primary`: accent fill, dark text, bold, one per screen. Disabled = 55% opacity. Touch targets at least 40px.
**Icons:** `.icon`: outline glyphs, 2px stroke, round caps, drawn in the text color (`currentColor`); no emoji, no filled icons.
