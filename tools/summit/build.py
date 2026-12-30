# Builds public/summit.html and public/cal/summit.ics for the DOTY Summit founding year offer (17 Dec 2026).
import datetime, html, os, re, sys
REPO = sys.argv[1]
CH = [
 ("2027-01-09","12 One on Ones","Every day you spend ten minutes alone with each kid, and they pick what you do."),
 ("2027-02-06","12 Phone Free Nights","From dinner to bedtime your phone stays in a drawer."),
 ("2027-03-06","12 Real Tools","Every day you hand them one real tool, show them how it works, and they use it."),
 ("2027-04-03","12 Days Outside","Every day you get them outside for twenty minutes before dinner, rain or sun."),
 ("2027-05-01","12 Tough Workouts","Every day you and the kids do one hard physical thing together."),
 ("2027-05-29","12 Day Build","You build one thing with them, a little every day, until it's done."),
 ("2027-06-26","12 Good Men to Call","Every day you and the kids pick one man who matters to you and call him."),
 ("2027-07-24","12 Sunsets","Every day ends outside with them, at sunset, around a fire or under the stars."),
 ("2027-08-21","12 Walks and Talks","Every day you take one of your kids on a walk, ask one question and listen."),
 ("2027-09-18","12 Meals They Make","Every day you make part of a meal with them, and they do the real work."),
 ("2027-10-16","12 Good Deeds","Every day you and the kids do one thing to help someone outside your house."),
 ("2027-11-13","12 Thank Yous","Every day you and the kids thank one person, out loud or with a note."),
 ("2027-12-11","12 Christmas Traditions","Every day you do one small Christmas thing with them that you'll do again next year."),
]
SHOW = {0, 5, 7, 12}  # the four names on the page (Dirk, 29 Dec 2026). The rest wait for the product session.
SEASONS = [
 ("Winter","Show up at home.","The first challenge is the easiest of the\u00a0year.","s-winter","A dad takes a selfie with his daughter and son beside their snowman.",0,3),
 ("Spring","Get outside and work.","Your build starts on Memorial\u00a0Day\u00a0weekend.","s-spring-b","A dad and three kids lean over notebooks on a tree stump in the woods.",3,6),
 ("Summer","Slow down and talk.","You end the warmest nights of the year\u00a0outside.","s-summer","A dad and his son stand by their tent at sunset.",6,9),
 ("Fall","Give to other people.","The year ends with a tradition your family\u00a0keeps.","s-fall","A dad and his daughter laugh at a farmers market stand.",9,13),
]
D = lambda s: datetime.date.fromisoformat(s)
def md(d): return d.strftime('%b ') + str(d.day)
e = html.escape
def glue(x): return '\u00a0'.join(x.rsplit(' ',1))
def row(i):
    d,n,t=CH[i]
    return f'<li><span class="dt"><b>{i+1}</b>{md(D(d))}</span><div><h4>{e(n)}</h4><p>{e(glue(t)).replace("&#x27;","&rsquo;")}</p></div></li>'
rows = ''.join(f'<div class="season"><img src="/images/summit/{img}.webp" width="800" height="600" alt="{e(alt)}" loading="lazy"><div class="sh"><span class="eb">{name} &middot; {"Challenges" if b-a>1 else "Challenge"} {a+1} to {b}</span><h3>{e(t1)}</h3><p>{e(t2)}</p></div><ol class="cal">{"".join(row(i) for i in range(a,b) if i in SHOW)}</ol></div>' for name,t1,t2,img,alt,a,b in SEASONS)

rows = rows.replace('\u00a0','&nbsp;')  # a glued last pair of words, so no word sits alone on a phone
# calendar: one all day event on each start day, reminder the night before
ev=[]
for i,(d,n,t) in enumerate(CH):
    s=D(d); end=s+datetime.timedelta(days=12); close=s-datetime.timedelta(days=2)
    tt=t.replace(",","\\,").replace(";","\\;")
    desc=f"{tt} 12 days\\, one small thing a day\\, and other dads do it too. Sign ups close {close.strftime('%a %b')} {close.day}."
    ev.append("\r\n".join(["BEGIN:VEVENT",f"UID:doty-summit-2027-{i+1:02d}@doty.media","DTSTAMP:20261217T000000Z",
      f"DTSTART;VALUE=DATE:{s:%Y%m%d}",f"DTEND;VALUE=DATE:{end:%Y%m%d}",f"SUMMARY:Dad Challenge {i+1}",
      f"DESCRIPTION:{desc}","TRANSP:TRANSPARENT","BEGIN:VALARM","ACTION:DISPLAY",f"DESCRIPTION:Tomorrow: Dad Challenge {i+1} starts","TRIGGER:-PT6H","END:VALARM","END:VEVENT"]))
ics="\r\n".join(["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Dad of the Year//DOTY Summit 2027//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH",
  "X-WR-CALNAME:DOTY Dad Challenges 2027","X-WR-CALDESC:Your 13 Dad Challenges for 2027. From Dad of the Year.","X-WR-TIMEZONE:America/Denver",*ev,"END:VCALENDAR"])+"\r\n"
# fold long lines at 74 octets
def fold(l):
    out=[];b=l.encode()
    while len(b)>74:
        cut=74
        while (b[cut]&0xC0)==0x80: cut-=1
        out.append(b[:cut].decode()); b=b' '+b[cut:]
    out.append(b.decode()); return "\r\n".join(out)
ics="\r\n".join(fold(l) for l in ics.split("\r\n"))
open(os.path.join(REPO,'public/cal/summit.ics'),'w',newline='').write(ics)

page=open(os.path.join(os.path.dirname(__file__),'summit.tpl.html')).read().replace('{{ROWS}}',rows)
open(os.path.join(REPO,'public/summit.html'),'w').write(page)
open(os.path.join(REPO,'public/summit-monthly.html'),'w').write(open(os.path.join(os.path.dirname(__file__),'monthly.tpl.html')).read())

# The same page for a dad who already owns 52 Saturday Mornings (public/summit-founding.html, 23 Dec 2026). He comes from an email, so a Yes
# opens Stripe's order form and never charges in one click. It is made from the page above, so the two never drift apart: each change below
# must find its line exactly as many times as it says, or the build stops.
F = os.path.join(os.path.dirname(__file__), 'founding')
part = lambda n: open(os.path.join(F, n)).read()
def swap(text, old, new, times=1):
    assert text.count(old) == times, f'summit-founding: expected {times} of {old[:60]!r}, found {text.count(old)}'
    return text.replace(old, new)
f = page
f = swap(f, "<script>window.DOTY_PAGE='summit';</script>", "<script>window.DOTY_PAGE='summit-founding';</script>")
f = swap(f, '</head>', part('head.html') + '</head>')
# The lines written for the minute after checkout come off: the order bar (it shows again once he has ordered here), the one click line, the no thanks link.
f = swap(f, '<div class="okbar">', '<div class="okbar" id="okbar" hidden>')
f = swap(f, '<header class="hero">', part('in.html') + '<header class="hero">')
f = swap(f, '<span class="eb-w">You just planned 52&nbsp;Saturdays</span>', '<span class="eb-w">You planned 52&nbsp;Saturdays</span>')
f = swap(f, '<span class="t1">One click charges the card you just&nbsp;used.</span>', '', 2)
f = swap(f, '<a class="no" id="no" href="/start?p=all">No thanks, take me to my&nbsp;order</a>\n', '')
# Dirk's shorter line under the bottom cards. The order form that opens next gives the date and where he cancels. On /summit one press charges the card, so both stay on that page.
f = swap(f, 'every four weeks from February&nbsp;6. Cancel&nbsp;any&nbsp;time at&nbsp;doty.media/manage.', 'every four weeks. Cancel any&nbsp;time.')
f = swap(f, '<footer class="sf">', part('sheet.html') + '<footer class="sf">')
a, b = f.rindex('<script>(function(){'), f.rindex('})();</script>') + len('})();</script>')
assert 'fetch(\'/api/oto\'' in f[a:b], 'summit-founding: the last script is not the one click script'
f = f[:a] + '<script>' + part('page.js') + '</script>' + f[b:]
assert '/api/oto' not in f and 'One click' not in f and 'Your order is safe' not in f
open(os.path.join(REPO,'public/summit-founding.html'),'w').write(f)
print('ok', len(CH))
