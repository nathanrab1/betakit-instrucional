# Design system

| | |
|---|---|
| Date | 2026-12-01 |
| Document | beta kit — um livro instrucional habitável |
| Role | Software Architect |
| Page | Project Foundation |
| Original foundation version | 0.1.0 |
| Source | Manual de Identidade Visual V1 |

The manual is the authoritative brand reference. This document translates it into tokens and implementation rules. It does not redesign the brand. Tokens live in `src/styles/tokens.css`. Font loading lives in `src/styles/typography.css`. Future components must consume those tokens instead of copying hexadecimal values, font names, or measurements.

The reference PDF is not published in this repository.

Brand deliverables stay compatible with the project’s Canva workflow: the same hex colors, the official type families, rectangular or fully round geometry, and hard shadows without blur. Do not add effects that the manual and a Canva brand kit cannot reproduce.

## Color palette

| Token | Value | Role |
|---|---|---|
| purple | `#6D18FF` | Primary brand background |
| blue | `#0254FF` | Accent and surface |
| yellow | `#FAD01D` | Highlights and buttons |
| gold | `#E8C223` | Shadow of yellow |
| paper | `#EEEADE` | Editorial background |
| white | `#FFFFFF` | Text on colored backgrounds |
| gray | `#3E3C44` | Body text |
| ink | `#0D0E12` | Borders and strong contrast |

Primitive tokens use the color names above. Semantic tokens map those roles:

| Semantic token | Primitive |
|---|---|
| `--color-bg-brand` | purple |
| `--color-bg-accent` | blue |
| `--color-bg-highlight` | yellow |
| `--color-bg-editorial` | paper |
| `--color-fg` | gray |
| `--color-fg-strong` | ink |
| `--color-fg-on-brand` | white |
| `--color-fg-on-accent` | white |
| `--color-fg-on-highlight` | ink |
| `--color-fg-on-editorial` | gray |
| `--color-border` | ink |
| `--color-shadow` | ink |
| `--color-shadow-highlight` | gold |

The standard combination is a purple background, yellow and blue accents, and white text. Paper is the light editorial surface. Contrast stays high.

Approved text pairings, measured against WCAG contrast:

| Foreground | Background | Ratio | Use |
|---|---|---|---|
| white | purple | 6.51:1 | Text on the brand background |
| white | blue | 5.65:1 | Text on the accent surface |
| ink | yellow | 12.96:1 | Text on highlights and buttons |
| ink | gold | 11.18:1 | Text on gold |
| gray | paper | 9.02:1 | Body text on the editorial background |
| ink | paper | 16.04:1 | Strong text on the editorial background |
| gray | white | 10.85:1 | Body text on white |

Do not use white on yellow, white on gold, white on paper, or ink as body text on purple or blue. Yellow on purple is an accent relationship, not a body-text pairing.

Inside the makerspace map, purple has one more job: it marks the objects the participant can use (today the coffee machine and the laser room computer's screen). Other furniture uses blue. The rule and its tiles are in [asset maintenance](asset-maintenance.md#tiled-workflow).

## Typography

| Role | Family | Weight |
|---|---|---|
| Expressive titles | Virgil | 400 |
| Subheadings and wordmark | Montserrat Bold | 700 |
| Body text | Montserrat Regular | 400 |
| Labels | Montserrat Alternates | 400 |

| Scale | Sizes |
|---|---|
| Display | 80px, 56px, 40px |
| Heading | 44px, 32px, 24px |
| Body | 20px, 16px, 14px |
| Line height | 1, 1.15, 1.45 |

Labels and the tagline are uppercase and use letter-spacing. The manual requires that spacing and does not publish a numeric tracking value. `--tracking-label` is `0.08em` as a provisional technical default until it can be measured from official artwork.

### Font files and licenses

All shipped font files are self-hosted in `src/assets/fonts/`, which `src/styles/typography.css` references with relative URLs so Vite adds the base path in the dev server and the build (an absolute `/assets/…` URL would miss `/betakit-instrucional` in the dev server). The Latin subset covers Brazilian Portuguese. Each family is accompanied by its license text.

| Family | File | License | Source |
|---|---|---|---|
| Virgil | `src/assets/fonts/virgil/Virgil.woff2` | SIL Open Font License 1.1. Copyright Ellinor Rapp. Reserved font name: Virgil. | https://github.com/excalidraw/virgil |
| Montserrat | `src/assets/fonts/montserrat/montserrat-latin.woff2` | SIL Open Font License 1.1. Variable font, weights 400–700. | Google Fonts |
| Montserrat Alternates | `src/assets/fonts/montserrat-alternates/montserrat-alternates-latin-400.woff2` | SIL Open Font License 1.1. Regular, weight 400. | Google Fonts |

The font files were not extracted from the brand PDF. Virgil’s CSS fallback is the generic `cursive` family, used only if the self-hosted file fails to load. Montserrat Alternates falls back to Montserrat, then a generic sans-serif.

## Logo

The official wordmark is “beta kit”: always lowercase, two words, Montserrat Bold.

| Variant | Specification |
|---|---|
| Light rectangular logo with tagline | White box, ink wordmark, gray tagline band. Default on purple and blue. |
| Dark rectangular logo with tagline | Ink box, white wordmark, white tagline band. For light backgrounds such as paper. |
| Compact wordmark | “beta kit” without the tagline. |

The tagline is CIRCUITOS PARA CONSTRUIR IDEIAS.

`public/assets/brand/` is reserved for the official logo files. No official master logo file is present in the current repository; the application uses the existing typographic wordmark treatment. Do not generate, reconstruct, or redraw the logo.

## Spacing

The original token numbers are preserved. There is no `space-7`, `space-9`, `space-11`, or similar intermediate step.

| Token | Value |
|---|---|
| space-1 | 4px |
| space-2 | 8px |
| space-3 | 12px |
| space-4 | 16px |
| space-5 | 24px |
| space-6 | 32px |
| space-8 | 48px |
| space-10 | 64px |
| space-12 | 80px |
| space-16 | 120px |

The manual’s social format is 1080 × 1350 with an 80px margin. That margin matches `space-12`. It is a brand format, not a web layout implemented in this phase.

## Geometry

Corner radius is binary:

| Token | Value |
|---|---|
| rectangular | 0 |
| fully rounded | 999px |

Do not introduce intermediate corner radii.

## Borders

| Token | Value |
|---|---|
| stroke-1 | 2px |
| stroke-2 | 4px |
| stroke-thick | 6px |
| official button border | 3px |

## Shadows

Hard shadows only. No blur, no soft elevation, and no transparency.

| Token | Value |
|---|---|
| hard | 8px 8px 0 |
| hard-sm | 4px 4px 0 |

The default shadow color is ink. Gold is the shadow color of yellow.

## Motion

| Token | Value |
|---|---|
| Fast duration | 120ms |
| Base duration | 200ms |
| Easing | `cubic-bezier(0.2, 0.9, 0.3, 1)` |

The official button feels like a physical key. These rules govern the implemented controls and future components.

- Resting state: straight corners, 3px ink border, 4px hard shadow.
- Hover: the control rises 1px and the shadow grows. The manual does not define a third shadow size, so the tokens move from the 4px hard shadow to the 8px hard shadow.
- Press: the control moves 4px down and to the right, and the shadow disappears.
- Timing: 120ms with the official easing.

## Graphic language

The manual’s graphic elements are:

- Solid circles, fully round, used as rhythm.
- Pixel arrows, in up, right, down, and left orientations.
- A repeated white cross pattern. Graphic fields do not use photographic backgrounds.
- Vertical stripes in ink and paper.
- Rectangular color panels.
- Yellow labels.

The manual also records these interface patterns; do not assume all variants are implemented:

- Buttons: primary, secondary, and outline; small, medium, and large. The manual does not publish pixel sizes for those three sizes.
- Chips: uppercase labels.
- Cards: paper, white, blue, purple, and ink.

Do not generate these graphic assets in the repository unless a later prompt asks for them.

## Voice

- Simple and direct.
- Curious and experimental.
- Technical without being inaccessible.
- Creative without being abstract.
- Accessible without being childish.
- No emoji. The playful tone comes from pixel arrows and color.
- Brand-facing titles are lowercase.
- The tagline and labels are uppercase, with letter-spacing.
- The name is always “beta kit”.

## Visual restrictions

Do not introduce:

- Generic SaaS styling.
- Rounded rectangular cards.
- Gradients.
- Glassmorphism.
- Soft shadows.
- Unrelated palettes.
- Generic dashboard layouts.
- Invented brand assets.
