---
name: "fetterplace-brand"
description: "Apply Fetterplace & Co. branding (colors, type, logos, page layout) to any PDF, HTML page, report, flyer, deck or artifact an agent makes for Fetterplace."
---

# Fetterplace & Co. branding

Use this whenever you make anything client-facing or team-facing for Fetterplace & Co. Real Estate: PDFs, HTML pages and artifacts, reports, flyers, one-pagers, decks, emails with designed content, charts. It follows the Fetterplace & Co. Branding Guidelines exactly as the /cma report uses them, so every output looks like it came from the same office.

This skill comes from the Fetterplace library, and its plugin carries the logos, fonts, a CSS file and a PDF helper inside it.

## Find the bundled files first
```
SK=$(dirname "$(dirname "$(find / -path '*fetterplace-brand/scripts/fetterplace_brand.py' -not -path '/proc/*' 2>/dev/null | head -1)")")
ls "$SK/assets/logos" "$SK/assets/fonts"
```
- `assets/logos/` logo PNGs (transparent), each with a `_white` version
- `assets/fonts/` Belleza, Montserrat (Regular/Medium/SemiBold/Bold), Cormorant Garamond (Light/Regular), already static and correctly named; OFL.txt license
- `assets/brand.css` CSS variables and base styles for HTML
- `scripts/fetterplace_brand.py` reportlab helpers (fonts, palette, header band, section titles, footer, team panel, logo placement)

If the find comes back empty (the plugin's files aren't on disk in this session), tell the user the logos and fonts didn't load, and ask them to check that the Fetterplace plugin is turned on under Plugins and to start a new chat. If it still fails, they should contact the Fetterplace office. Never redraw a logo to work around it.

Quick check: `python3 "$SK/scripts/fetterplace_brand.py" demo /home/claude/brand_demo.pdf` writes a one-page sample.

## Colors
| Name | Hex | Use |
|---|---|---|
| Deep teal | #094856 | Header bands, covers, headings, primary accent, links |
| Olive charcoal | #3A4334 | Body text |
| Sage | #9D9C80 | Rules under section titles, thin accent band under headers |
| Taupe | #B29C89 | Secondary accent (map pins, second chart series) |
| Stone | #D4CAC0 | Text on teal, light panels |
| Slate | #99ABAE | Muted accent, gray stand-in |
| Paper | #FDFBF8 | Page background (never pure white pages) |

Supporting tints: muted text #6E7468, panel #F2EDE7, hairline #E4DDD5, light teal shade #E7ECEC, positive #4E6A3B, negative #9B5B45. No other colors: no bright blues or reds, no Windermere blue as a main color, no default chart palettes. Chart series in this order: teal, taupe, sage, slate, olive.

## Type
- Headings: Freight Big Light (licensed). Stand-in: Cormorant Garamond Light (bundled).
- Subheadings, section titles, kickers: Belleza, UPPERCASE, letterspaced (about 1.4-1.6 pt at 9 pt; CSS letter-spacing ~0.15em).
- Body: Mont (licensed). Stand-in: Montserrat (bundled), Regular for text, Medium/SemiBold for emphasis.
- Body text is small and airy: about 7.5-8 pt in PDFs, 14-15 px on the web, generous leading, olive charcoal.
- Licensed fonts, if the user has them: FP_HEAD_FONT=<Freight Big .ttf> and FP_BODY_DIR=<folder with Mont-Regular/Medium/SemiBold/Bold.ttf> switch the PDF helper over.
- HTML: load Belleza, Cormorant Garamond (300, 400) and Montserrat (400-700) from Google Fonts (the link is at the top of brand.css), or embed the bundled .ttf files with @font-face.

## Logos
- logo_primary: JF mark | FETTERPLACE & CO. / REAL ESTATE. White version in every header band and on covers.
- logo_cobrand: Fetterplace & Co. | Windermere. Covers, back covers, contact/team panels.
- logo_circle: circular mark for page footers.
- logo_badge: stacked mark for back covers and closing pages.
- logo_wordmark: name only, for tight horizontal spaces.

Always place the PNG. Never retype, redraw, trace or recolor a logo as text or SVG. Scale by height or width only (no stretching), keep clear space around it, use the `_white` version on teal and the color version on paper. For an HTML artifact, publish the PNGs with the page or embed them as data URIs.

## Layout pattern
- Paper background, letter size for print, 42 pt margins.
- Header band: full-width deep teal (about 112 pt on a cover/first page, 66 pt on inner pages), a 2.5 pt sage band directly beneath, white logo_primary at top left (24 pt tall), a Belleza uppercase kicker in white at top right, the title in the heading font in white, a facts/date line in stone.
- Section titles: Belleza uppercase in teal with a 0.7 pt sage rule underneath.
- Panels: rounded #F2EDE7 boxes for callouts and the team block.
- Footer: small muted fine print at left, logo_circle at bottom right, "Page X of Y".
- Team/contact panel: "YOUR FETTERPLACE TEAM" in Belleza; each agent's name · title (Mont SemiBold), phone, email in teal, web in muted; logo_cobrand at right with the office block under it.

Office block (exact):
Fetterplace & Co. Real Estate
1200 Bethel Ave
Port Orchard, WA 98366
Office (360) 535-7763 · fetterplaceco.com

## Agent contact details
Agent names, titles and phones are on https://www.fetterplaceco.com/about/ and each profile at https://www.fetterplaceco.com/agents/<first-last>/ (read them in the browser; plain web fetches often fail on that site). Emails aren't on the site: ask, never guess.

## By output type
- PDF: `sys.path.insert(0, f"{SK}/scripts"); import fetterplace_brand as fb`. Use fb.register_fonts(), fb.header(), fb.section(), fb.para(), fb.team(), fb.footer(), fb.logo() and the color constants (fb.TEAL, fb.INK, fb.SAGE, ...). The module docstring has a full example.
- HTML page, artifact or dashboard: copy brand.css into the page's <style> (one self-contained file) and use its classes: .fp-band header with the white primary logo, .fp-section titles, .fp-panel, .fp-footer.
- Docs, Slides, Design and other artifact types: apply the same palette, fonts and logos through the type's own theme or style options as far as it allows; if a Fetterplace Design System artifact exists, use it.
- Word, PowerPoint, Excel files: theme colors from the palette, Cormorant Garamond/Montserrat/Belleza (fall back to Georgia/Arial if the fonts can't be embedded), primary logo top left, cobrand logo on title/closing pages.
- Charts: series in palette order, olive text, hairline gridlines #E4DDD5, no other colors.

## Rules
- Fetterplace & Co. branding only. Remove third-party logos and page furniture (NWMLS, Matrix, Zillow, etc.); keep required text data-source credits (e.g. "Source: NWMLS / Realist") and listing photos as they come.
- Co-brand with Windermere only through logo_cobrand, never by adding Windermere's colors.
- Before delivering, look at every page (for PDFs: `pdftoppm -r 50 -png out.pdf page` and view the images; for HTML: a screenshot): logos present and undistorted, nothing overlapping or cut off, contacts correct, colors and fonts as above.
- The logos are Fetterplace & Co. brand assets, for Fetterplace work only. The fonts are free under the SIL Open Font License.
- When an agent wants the brand look changed for everyone, ask them to send the change to the Fetterplace office, which updates the shared library.
