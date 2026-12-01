"""Rastík, maskot GearGrow (SVG z claude/geargrow-instagram.md), poskladaný z rovnakých dielov."""

INK = "#5a4410"
SHADOW = '<ellipse cx="100" cy="286" rx="52" ry="8" fill="#000" opacity=".08"/>'


def _feet(lx, rx, y):
    out = ""
    for x in (lx, rx):
        out += (f'<ellipse cx="{x}" cy="{y}" rx="15" ry="7.5" fill="#2b7a63"/>'
                f'<ellipse cx="{x-3}" cy="{y-3}" rx="6" ry="2.5" fill="#fff" opacity=".35"/>')
    return out


LEGS = (f'<path d="M86 232 L80 270 M114 232 L120 270" stroke="{INK}" stroke-width="6" stroke-linecap="round" fill="none"/>'
        + _feet(73, 127, 274))
LEGS_TOGETHER = (f'<path d="M93 232 L93 269 M107 232 L107 269" stroke="{INK}" stroke-width="6" stroke-linecap="round" fill="none"/>'
                 '<ellipse cx="86" cy="274" rx="13" ry="7.5" fill="#2b7a63"/><ellipse cx="83" cy="271" rx="5" ry="2.5" fill="#fff" opacity=".35"/>'
                 '<ellipse cx="114" cy="274" rx="13" ry="7.5" fill="#2b7a63"/><ellipse cx="111" cy="271" rx="5" ry="2.5" fill="#fff" opacity=".35"/>')
LEGS_JUMP = (f'<path d="M86 232 L76 268 M114 232 L124 268" stroke="{INK}" stroke-width="6" stroke-linecap="round" fill="none"/>'
             + _feet(68, 132, 272))


def _ticks():
    lines = []
    for i, y in enumerate(range(62, 233, 10)):
        x2 = 80 if i % 5 == 0 else 72
        lines.append(f'<line x1="62" y1="{y}" x2="{x2}" y2="{y}"/>')
    return f'<g stroke="{INK}" stroke-width="2">{"".join(lines)}</g>'


BODY = (f'<rect x="62" y="40" width="76" height="196" rx="14" fill="#ffd97a" stroke="{INK}" stroke-width="3"/>'
        '<path d="M124 43 h4 a8 8 0 0 1 8 8 v174 a8 8 0 0 1 -8 8 h-4z" fill="#e8b84a" opacity=".55"/>'
        + _ticks()
        + f'<circle cx="89" cy="90" r="11" fill="#fff" stroke="{INK}" stroke-width="2"/>'
        + f'<circle cx="115" cy="90" r="11" fill="#fff" stroke="{INK}" stroke-width="2"/>')

CHEEKS = ('<ellipse cx="81" cy="108" rx="6" ry="4" fill="#ff9fb0" opacity=".7"/>'
          '<ellipse cx="124" cy="108" rx="6" ry="4" fill="#ff9fb0" opacity=".7"/>')
BROWS_UP = f'<path d="M82 72 q7 -5 14 -1 M108 71 q7 -4 14 1" stroke="{INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
BROWS_FOCUS = f'<path d="M82 75 q7 -2 14 1 M108 76 q7 -3 14 -1" stroke="{INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
SMILE = f'<path d="M91 110 Q102 122 113 110" stroke="{INK}" stroke-width="3" fill="none" stroke-linecap="round"/>'


def _pupils(dx, dy):
    return (f'<circle cx="{89+dx}" cy="{90+dy}" r="5" fill="#2d2b3d"/><circle cx="{115+dx}" cy="{90+dy}" r="5" fill="#2d2b3d"/>'
            f'<circle cx="{91+dx}" cy="{88+dy}" r="1.8" fill="#fff"/><circle cx="{117+dx}" cy="{88+dy}" r="1.8" fill="#fff"/>')


def _arm(d, hx, hy):
    return (f'<path d="{d}" stroke="{INK}" stroke-width="6" fill="none" stroke-linecap="round"/>'
            f'<circle cx="{hx}" cy="{hy}" r="7.5" fill="#ffd97a" stroke="{INK}" stroke-width="3"/>')


def _svg(inner, label):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" role="img" aria-label="{label}">{inner}</svg>'


def mava():
    return _svg(SHADOW + LEGS + _arm("M138 150 Q156 166 162 186", 163, 190) + _arm("M62 150 Q40 136 32 108", 31, 103)
                + BODY + _pupils(2, 2) + BROWS_UP + CHEEKS + SMILE, "Rastík máva")


def ukazuje():
    return _svg(SHADOW + LEGS + _arm("M62 152 Q50 172 50 196", 50, 200) + BODY + _pupils(4, 1) + BROWS_UP + CHEEKS + SMILE
                + _arm("M138 140 Q160 132 182 128", 186, 127), "Rastík ukazuje")


def meria():
    book = ('<g transform="translate(150 150) rotate(-4)"><rect x="0" y="-38" width="30" height="76" rx="3" fill="#7fb5e8" '
            f'stroke="{INK}" stroke-width="3"/><rect x="3" y="-34" width="5" height="68" fill="#5b93c9"/>'
            '<line x1="12" y1="-20" x2="24" y2="-20" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></g>')
    mouth = f'<path d="M96 112 Q102 117 108 112" stroke="{INK}" stroke-width="3" fill="none" stroke-linecap="round"/>'
    return _svg(SHADOW + LEGS + _arm("M62 152 Q46 170 48 194", 48, 198) + BODY + _pupils(4, 3) + BROWS_FOCUS + CHEEKS + mouth
                + book + _arm("M138 146 Q148 150 152 156", 152, 158), "Rastík drží knihu pri meraní")


def tesi_sa():
    mouth = (f'<path d="M90 108 Q102 128 114 108 Z" fill="#c2412b" stroke="{INK}" stroke-width="2.5" stroke-linejoin="round"/>'
             '<path d="M96 117 Q102 122 108 117" fill="#ff9fb0"/>')
    return _svg(SHADOW + LEGS_JUMP + _arm("M62 146 Q44 120 40 92", 39, 87) + _arm("M138 146 Q156 120 160 92", 161, 87)
                + BODY + _pupils(2, 2) + BROWS_UP + CHEEKS + mouth, "Rastík sa teší")


def inner(svg):
    """Obsah SVG bez vonkajšieho tagu (na vloženie do väčšej scény cez <g transform>)."""
    return svg[svg.index(">") + 1: svg.rindex("</svg>")]


def stoji_meria_sa():
    """Stojí vzpriamene, ruky pri tele, pozerá nahor na knihu na hlave."""
    return _svg(SHADOW + LEGS_TOGETHER + _arm("M62 152 Q52 174 54 198", 54, 202) + _arm("M138 152 Q148 174 146 198", 146, 202)
                + BODY + _pupils(1, -3) + BROWS_UP + CHEEKS + SMILE, "Rastík stojí pri stene")
