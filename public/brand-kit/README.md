# LinkedLoom Brand Logo Kit

Ready-to-use, box-free LL mark assets for **LinkedLoom** built to the design system tokens. SVG and PNG logos have transparent backgrounds; JPG exports use a flat canvas.

## Brand Palette
- **Loom Teal (Primary Accent):** `#357D72`
- **Dark Canvas / Surface / Border:** `#0B0B0C` / `#131314` / `#2A2A2D`
- **Dark Ink:** `#EDEDEE`
- **Light Canvas / Surface / Border:** `#F7F8FA` / `#FFFFFF` / `#E2E6EA`
- **Light Ink:** `#20242B`

## Folder Contents
- `01-icons/` — Standalone transparent LL icons in Dark, Light, Loom Teal, and Mark-Only (SVG, PNG 512px & 1024px, JPG 1024px)
- `02-horizontal-logos/` — Horizontal LL mark + "LinkedLoom" wordmark lockups for dark, light, and teal themes (SVG, transparent PNG 2000px, JPG 2000px)
- `03-favicons/` — Multi-size `favicon.ico` (16/32/48/64), `favicon.svg`, PNG favicons, `apple-touch-icon.png` (180x180), Android Chrome icons, and `site.webmanifest`
- `04-social-and-brand/` — Open Graph banners (`1200x630` PNG & JPG) and square social avatars (`800x800` PNG)

## Application use

The app uses the mark-only SVGs with a text wordmark in `components/landing/Wordmark.tsx`. File-based icons live in `app/`; `public/site.webmanifest` points to the install icons. Regenerate exports with `node scripts/build-brand-kit.mjs`.
