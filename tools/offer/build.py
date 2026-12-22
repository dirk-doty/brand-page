#!/usr/bin/env python3
"""The Saturday System's list of what a dad gets is ONE block, shown on two pages:
the sales page (public/saturdays.html) and the Dad Score results page (public/your-score.html).

To change the list (a name, a line, a value, a picture, the order): edit tools/offer/block.html, then run

    python3 tools/offer/build.py .

It writes the block into both pages. It also copies the list's styles from the sales page into the results page, so
the list's look is set in ONE place too: the <style> of public/saturdays.html. Nothing else in either page is touched.

    python3 tools/offer/build.py . --check     exit 1 if either page is out of step, and write nothing

Not stamped here: the numbers and words beside the list (total value, the price, what arrives when, the add on, the
button). They sit in each page's own order card, so change them on both pages by hand. The test offer-block.test.mjs
in the order test folder fails when the two pages disagree on any of it.

How the styles are copied. On the results page the list sits inside the offer card, which is a narrow column on every
screen: as wide as the phone on a phone, about 600px on a laptop. So the results page takes
  - the sales page's phone rules (max-width 760, 480, 340) as they are, and
  - from 761px up, the rules the sales page uses when ITS list is about 600px wide (981 to 1180px).
The sales page's tablet and wide rules don't apply to a 600px column and are left out. Every rule is scoped under
.slist so it can't touch the rest of the results page. The results page adds a few rules of its own right after the
copied ones (the card's padding, the yellow box): those are written by hand in public/your-score.html.

Check the copy with the real pages after any change to the list's styles: the list on the results page at 1280px wide
should match the sales page at 1180px, and the two pages should match at every phone width.
"""
import re, sys, pathlib

SALES, SCORE = 'public/saturdays.html', 'public/your-score.html'
OPEN = '<div class="slist">'
CSS_A = '/* offer list styles: start. Written by tools/offer/build.py from the sales page. Change them there, not here. */'
CSS_B = '/* offer list styles: end */'
LIST_CLASS = re.compile(r'\.(slist|grp|pkg|it|subs|subl|sub|snm|cnt)(?![\w-])')
LAPTOP_AS, PHONES = 1180, (320, 340, 341, 480, 481, 760)


def span(html, where=''):
    """(start, end) of the one <div class="slist"> ... </div> in html, matching divs by depth."""
    if html.count(OPEN) != 1:
        raise SystemExit(f'{where}: expected one {OPEN}, found {html.count(OPEN)}')
    start = html.index(OPEN)
    depth = 0
    for m in re.finditer(r'<div\b|</div>', html[start:]):
        depth += 1 if m.group() != '</div>' else -1
        if depth == 0:
            return start, start + m.end()
    raise SystemExit(f'{where}: the block never closes')


def rules(css):
    """[(media or None, selector, body)] in source order. One level of @media is all the sales page uses."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out = []

    def walk(text, media):
        k = 0
        while True:
            b = text.find('{', k)
            if b < 0:
                return
            depth, j = 0, b
            while j < len(text):
                depth += (text[j] == '{') - (text[j] == '}')
                if depth == 0:
                    break
                j += 1
            sel, body = text[k:b].strip(), text[b + 1:j]
            if sel.startswith('@media'):
                if media:
                    raise SystemExit('nested @media in the sales page: ' + sel)
                walk(body, sel)
            elif not sel.startswith('@'):
                out.append((media, sel, body.strip()))
            k = j + 1

    walk(css, None)
    return out


def applies(media, width):
    conds = re.findall(r'\((min|max)-width:\s*(\d+)px\)', media)
    if not conds:
        raise SystemExit('a list rule sits in a media query this script cannot read: ' + media)
    return all(width >= int(v) if k == 'min' else width <= int(v) for k, v in conds)


def port_css(sales_html):
    css = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', sales_html, flags=re.S))
    out = []
    for media, sel, body in rules(css):
        keep = [p.strip() for p in sel.split(',')]
        keep = [p for p in keep if LIST_CLASS.search(p)
                and '.stk1' not in p and not p.startswith('.stk ')   # the sales page's own two column layout
                and p != '.slist' and ':last-child' not in p         # its column border and its last row
                and '.inc' not in p]                                 # checklists the block doesn't hold
        if not keep:
            continue
        if media is None:
            target = ''
        else:
            laptop = applies(media, LAPTOP_AS)
            phone = any(applies(media, w) for w in PHONES)
            if laptop and phone:
                raise SystemExit('a list rule applies on phones and laptops at once: ' + media)
            if laptop:
                target = '@media(min-width:761px)'
            elif phone:
                target = '@media(max-width:%spx)' % re.search(r'max-width:\s*(\d+)px', media).group(1)
            else:
                continue
        if target == '@media(min-width:761px)':
            body = re.sub(r'min\((\d+px),[\d.]+vw\)', r'\1', body)   # a size tied to the sales page's window width
        scoped = ','.join(p if p.startswith('.slist') else '.slist ' + p for p in keep)
        out.append((target, f'{scoped}{{{body}}}'))
    # two page-wide rules of the sales page that the list leans on (img{max-width:100%;height:auto} and .nw{white-space:nowrap})
    lines, i = ['.slist img{max-width:100%;height:auto}.slist .nw{white-space:nowrap}'], 0
    while i < len(out):
        target, group = out[i][0], []
        while i < len(out) and out[i][0] == target:
            group.append(out[i][1])
            i += 1
        lines.append(''.join(group) if not target else f'{target}{{{"".join(group)}}}')
    return '\n'.join(lines)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    root = pathlib.Path(args[0] if args else '.')
    check = '--check' in sys.argv
    block = (root / 'tools/offer/block.html').read_text(encoding='utf-8').strip('\n')
    if span(block, 'block.html') != (0, len(block)):
        raise SystemExit('block.html must hold the block and nothing else')
    want, bad = {}, 0
    for name in (SALES, SCORE):
        html = (root / name).read_text(encoding='utf-8')
        s, e = span(html, name)
        want[name] = html[:s] + block + html[e:]
    score = want[SCORE]
    if score.count(CSS_A) != 1 or score.count(CSS_B) != 1:
        raise SystemExit(f'{SCORE}: the two "offer list styles" comment lines must each be there once')
    a, b = score.index(CSS_A) + len(CSS_A), score.index(CSS_B)
    want[SCORE] = score[:a] + '\n' + port_css(want[SALES]) + '\n' + score[b:]
    for name in (SALES, SCORE):
        path = root / name
        if path.read_text(encoding='utf-8') == want[name]:
            print(f'{name}: up to date')
        elif check:
            print(f'{name}: OUT OF STEP with tools/offer/block.html or the sales page styles. Run tools/offer/build.py')
            bad = 1
        else:
            path.write_text(want[name], encoding='utf-8')
            print(f'{name}: written')
    sys.exit(bad)


if __name__ == '__main__':
    main()
