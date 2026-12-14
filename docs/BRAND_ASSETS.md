# LinkedLoom brand assets

The [brand kit](../public/brand-kit/README.md) contains the box-free LL mark in light, dark, teal, and monochrome variants. PNG and SVG logos are transparent. JPG exports keep a flat canvas because JPG does not support transparency.

| Use | Asset |
|---|---|
| Public header, footer, auth screens, app sidebar | Theme-aware mark-only SVG plus the LinkedLoom name in `components/landing/Wordmark.tsx` |
| Mobile app header | Theme-aware mark-only SVG |
| Browser favicon | `app/favicon.ico` and the theme-aware `app/icon.svg` |
| Apple touch icon | `app/apple-icon.png` |
| Android install icons | `public/site.webmanifest` points to the transparent 192 and 512 px kit PNGs |
| Link previews | `app/opengraph-image.png` and `app/twitter-image.png` use the box-free light banner |
| Downloadable exports | `public/brand-kit/` keeps SVG, PNG, JPG, icon, favicon, and social variants |

Run `node scripts/build-brand-kit.mjs` after changing the mark-only SVGs to regenerate the matching exports and app copies.
