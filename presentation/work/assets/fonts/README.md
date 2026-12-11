# Local font assets

These WOFF2 subsets are vendored so CampusFind never requests a font from the internet during use. The Latin display/UI/data subsets and the Bengali fallback are variable fonts; CSS restricts their UI use to the specified weights. Latin text uses the first three families, Bengali glyphs use Noto Sans Bengali. Every face uses `font-display: swap`.

Downloaded 2026-11-29 from the official Google Fonts delivery service. The upstream project metadata and SIL Open Font License copies come from the official [google/fonts repository](https://github.com/google/fonts/tree/main/ofl).

| Local file | Family | Coverage | Bytes |
|---|---|---|---:|
| bricolage-grotesque-latin.woff2 | Bricolage Grotesque | Latin | 76888 |
| instrument-sans-latin.woff2 | Instrument Sans | Latin | 30092 |
| jetbrains-mono-latin.woff2 | JetBrains Mono | Latin | 31432 |
| noto-sans-bengali.woff2 | Noto Sans Bengali | Bengali | 107720 |

Source font CSS: `https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,200..800&family=Instrument+Sans:wght@400..700&family=JetBrains+Mono:wght@400..600&family=Noto+Sans+Bengali:wght@400..600&display=swap` (modern WOFF2-capable user agent).

Each adjacent `*-OFL.txt` contains the complete upstream license. These fonts are assets, not JavaScript dependencies.
