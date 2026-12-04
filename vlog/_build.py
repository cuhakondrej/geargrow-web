"""Vlog GearGrow: z vlog/posts.json v repozitári geargrow-web vytvorí vlog/index.html a vlog/<slug>/index.html.

Použitie: python3 vlog_build.py /cesta/ku/geargrow-web
Médiá (01.png…, video.mp4, poster.jpg) musia byť už v vlog/<slug>/. Stránky sú statické, bez JavaScriptu.
Záznam v posts.json:
  {"slug": "2026-12-03-bicykel-pod-stromcek", "date": "2026-12-03", "format": "Karusel" | "Reel" | "Obrázok",
   "title": "...", "description": "jedna veta do zoznamu a meta description",
   "body": ["odsek", "odsek"],                 # text príspevku bez hashtagov a emoji
   "images": [{"file": "01.png", "alt": "..."}],
   "video": {"file": "video.mp4", "poster": "poster.jpg", "transcript": "..."} | null,
   "links": [{"href": "/velkost-detskeho-bicykla/", "text": "Návod: veľkosť detského bicykla"}]}
"""
import html
import json
import pathlib
import sys

SITE = "https://geargrow.sk"
MONTHS = ["januára", "februára", "marca", "apríla", "mája", "júna", "júla", "augusta", "septembra", "októbra",
          "novembra", "decembra"]
CSP = ("default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; "
       "object-src 'none'; base-uri 'none'; form-action 'none'; upgrade-insecure-requests")

CSS = """
:root{--bg:#fffcf7;--surface:#fff;--ink:#2d2b3d;--muted:#666377;--line:#ebe5dc;--accent:#2b7a63;--accent-soft:#dcf2e8;
--tape:#ffd97a;--tape-ink:#5a4410;--butter:#fff3c8;--btn:#a8e0c9;--btn-ink:#173d31;
--font-display:ui-rounded,"SF Pro Rounded","Segoe UI Variable Display","Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif;
--font-body:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color-scheme:light}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 var(--font-body)}
a{color:var(--accent)}
.wrap{max-width:760px;margin:0 auto;padding:0 20px}
header.top{border-bottom:1px solid var(--line);background:var(--surface)}
header.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;height:60px;max-width:1080px}
.brand{display:flex;align-items:center;gap:8px;font:800 20px var(--font-display);color:var(--ink);text-decoration:none}
nav a{margin-left:18px;color:var(--ink);text-decoration:none;font-weight:600;font-size:15px}
nav a[aria-current]{color:var(--accent)}
main{padding:28px 0 56px}
.crumbs{font-size:14px;color:var(--muted)}
.crumbs a{color:var(--muted)}
h1{font:800 clamp(30px,6vw,44px)/1.1 var(--font-display);letter-spacing:-.01em;margin:10px 0 8px}
.meta{display:flex;gap:10px;align-items:center;color:var(--muted);font-size:15px;margin-bottom:22px}
.tag{background:var(--accent-soft);color:var(--btn-ink);border-radius:999px;padding:2px 12px;font-weight:700;font-size:13px}
.lead{font-size:19px;color:#45425a}
.slides{display:grid;gap:16px;margin:24px 0}
.slides img,video{width:100%;height:auto;border-radius:18px;border:1px solid var(--line);display:block;background:var(--surface)}
video{max-width:420px;margin:24px auto}
.body p{margin:0 0 14px}
.cta{background:var(--butter);border-radius:18px;padding:22px 24px;margin:28px 0}
.cta p{margin:0 0 14px;font-weight:600}
.btn{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;font-weight:700;border-radius:999px;padding:12px 22px}
.links{padding-left:20px}
.transcript{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:6px 18px;margin-top:16px}
.transcript summary{cursor:pointer;font-weight:700;padding:10px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:20px;margin-top:28px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:18px;overflow:hidden;text-decoration:none;color:var(--ink);display:flex;flex-direction:column}
.card img{width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;display:block;border-bottom:1px solid var(--line)}
.card div{padding:14px 16px 18px}
.card h2{font:800 19px/1.25 var(--font-display);margin:6px 0}
.card p{margin:0;color:var(--muted);font-size:15px;line-height:1.45}
footer{border-top:1px solid var(--line);color:var(--muted);font-size:14px;padding:22px 0}
@media (max-width:560px){nav a:not(.keep){display:none}}
"""

LOGO = ('<svg width="28" height="28" viewBox="0 0 30 30" aria-hidden="true"><rect x="9" y="1" width="12" height="28" rx="3" fill="#ffd97a"/>'
        '<path d="M9 6h5M9 10h3M9 14h5M9 18h3M9 22h5M9 26h3" stroke="#5a4410" stroke-width="1.6"/>'
        '<path d="M24 12l3-4 3 4" fill="none" stroke="#2b7a63" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" transform="translate(-4 0)"/></svg>')


def e(s):
    return html.escape(s, quote=True)


def sk_date(iso):
    y, m, d = iso.split("-")
    return f"{int(d)}. {MONTHS[int(m) - 1]} {y}"


def page(title, description, canonical, og_image, body, og_type="website"):
    return f"""<!doctype html>
<html lang="sk">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light">
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
<link rel="canonical" href="{canonical}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:type" content="{og_type}">
<meta property="og:locale" content="sk_SK">
<meta property="og:url" content="{canonical}">
{f'<meta property="og:image" content="{og_image}">' if og_image else ''}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>{CSS}</style>
</head>
<body>
<header class="top"><div class="wrap">
<a class="brand" href="/" aria-label="GearGrow – na začiatok">{LOGO}GearGrow</a>
<nav aria-label="Hlavná navigácia"><a class="keep" href="/">Kalkulačka</a><a href="/#navody">Návody</a><a class="keep" href="/vlog/" aria-current="page">Vlog</a></nav>
</div></header>
<main><div class="wrap">
{body}
</div></main>
<footer><div class="wrap">GearGrow · bezplatná kalkulačka veľkosti pre deti · <a href="/">geargrow.sk</a> · Instagram <a href="https://www.instagram.com/geargrow.sk/">@geargrow.sk</a></div></footer>
</body>
</html>
"""


def post_page(p):
    url = f"{SITE}/vlog/{p['slug']}/"
    og = f"{url}{p['images'][0]['file']}" if p.get("images") else (f"{url}{p['video']['poster']}" if p.get("video") else None)
    parts = [f'<div class="crumbs"><a href="/vlog/">Vlog</a> / {e(p["title"])}</div>',
             f'<h1>{e(p["title"])}</h1>',
             f'<div class="meta"><time datetime="{p["date"]}">{sk_date(p["date"])}</time><span class="tag">{e(p["format"])}</span></div>',
             f'<p class="lead">{e(p["description"])}</p>']
    if p.get("video"):
        v = p["video"]
        parts.append(f'<video controls playsinline preload="metadata" poster="{e(v["poster"])}" width="1080" height="1920">'
                     f'<source src="{e(v["file"])}" type="video/mp4"></video>')
        if v.get("transcript"):
            parts.append(f'<details class="transcript"><summary>Prepis videa</summary><p>{e(v["transcript"])}</p></details>')
    if p.get("images"):
        imgs = "".join(f'<img src="{e(i["file"])}" alt="{e(i["alt"])}" width="1080" height="1350" loading="{"eager" if n == 0 else "lazy"}">'
                       for n, i in enumerate(p["images"]))
        parts.append(f'<div class="slides">{imgs}</div>')
    parts.append('<div class="body">' + "".join(f"<p>{e(t)}</p>" for t in p.get("body", [])) + "</div>")
    parts.append('<div class="cta"><p>Akú veľkosť bude vaše dieťa potrebovať v sezóne? Kalkulačka je zadarmo, bez registrácie a nič sa neukladá.</p>'
                 '<a class="btn" href="/">Otvoriť kalkulačku</a></div>')
    if p.get("links"):
        parts.append('<ul class="links">' + "".join(f'<li><a href="{e(l["href"])}">{e(l["text"])}</a></li>' for l in p["links"]) + "</ul>")
    parts.append('<p><a href="/vlog/">← Všetky príspevky</a></p>')
    return page(f"{p['title']} | Vlog GearGrow", p["description"], url, og, "\n".join(parts), "article")


def index_page(posts):
    cards = []
    for p in posts:
        thumb = p["images"][0]["file"] if p.get("images") else p["video"]["poster"]
        cards.append(f'<a class="card" href="/vlog/{p["slug"]}/"><img src="/vlog/{p["slug"]}/{e(thumb)}" alt="" width="1080" height="1350" loading="lazy">'
                     f'<div><time datetime="{p["date"]}" class="crumbs">{sk_date(p["date"])} · {e(p["format"])}</time>'
                     f'<h2>{e(p["title"])}</h2><p>{e(p["description"])}</p></div></a>')
    body = ('<h1>Vlog GearGrow</h1><p class="lead">Krátke tipy, ako zmerať dieťa a vybrať správnu veľkosť oblečenia, obuvi a výbavy na sezónu. '
            'Rovnaké príspevky nájdete aj na Instagrame <a href="https://www.instagram.com/geargrow.sk/">@geargrow.sk</a>.</p>'
            f'<div class="grid">{"".join(cards)}</div>')
    return page("Vlog GearGrow – tipy na veľkosti detského oblečenia a výbavy",
                "Krátke tipy, ako zmerať dieťa a vybrať správnu veľkosť oblečenia, obuvi, bicykla, lyží a korčúľ na sezónu.",
                f"{SITE}/vlog/", None, body)


def main(repo):
    vlog = pathlib.Path(repo) / "vlog"
    posts = sorted(json.loads((vlog / "posts.json").read_text(encoding="utf-8")), key=lambda p: p["date"], reverse=True)
    for p in posts:
        d = vlog / p["slug"]
        for f in [i["file"] for i in p.get("images", [])] + ([p["video"]["file"], p["video"]["poster"]] if p.get("video") else []):
            if not (d / f).exists():
                sys.exit(f"Chýba súbor {d / f}")
        (d / "index.html").write_text(post_page(p), encoding="utf-8")
    (vlog / "index.html").write_text(index_page(posts), encoding="utf-8")
    print(f"Vlog: {len(posts)} príspevkov")


if __name__ == "__main__":
    main(sys.argv[1])
