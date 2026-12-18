# Builds public/summit.html and public/cal/summit.ics for the DOTY Summit founding year offer (17 Dec 2026).
import datetime, html, os, re, sys
REPO = sys.argv[1]
CH = [
 ("2027-01-09","Ten Minutes Each","Every day you spend ten minutes alone with each kid, and they pick what you do."),
 ("2027-02-06","Phone Down","From dinner to bedtime your phone stays in a drawer."),
 ("2027-03-06","Teach Them Tools","Every day you show them one real job with a real tool, a hammer one day and a tire gauge the next."),
 ("2027-04-03","Out the Door","Every day you get them outside for twenty minutes before dinner, rain or sun."),
 ("2027-05-01","Move Together","Every day you and the kids do one hard thing with your bodies. Push ups, a race to the corner or a hill."),
 ("2027-05-29","Build One Thing","You pick one thing to build with them and work on it a little every day until it's done."),
 ("2027-06-26","Call the Guys","Every day you call or text one man who matters to you, and the kids help you pick who."),
 ("2027-07-24","Fire and Stars","Every day ends outside with them, at a fire, on a flashlight walk or looking up at the stars."),
 ("2027-08-21","Walk and Talk","Every day you take one kid on a short walk, just the two of you. You ask one question and listen."),
 ("2027-09-18","Feed the Family","Every day you and the kids make one part of a meal together, and they do the real work."),
 ("2027-10-16","Lend a Hand","Every day you and the kids do one job for someone outside your house. Rake a yard, carry groceries or fix a gate."),
 ("2027-11-13","Say Thanks","Every day you and the kids thank one person, out loud or with a note they write."),
 ("2027-12-11","Start a Tradition","Every day you do one small Christmas thing with them that you'll do again next year."),
]
D = lambda s: datetime.date.fromisoformat(s)
def md(d): return d.strftime('%b ') + str(d.day)
e = html.escape
rows = ''.join(f'<li><span class="dt"><b>{i+1}</b>{md(D(d))}</span><div><h3>12 Days, {e(n)}</h3><p>{e(t)}</p></div></li>' for i,(d,n,t) in enumerate(CH))

# calendar: one all day event on each start day, reminder the night before
ev=[]
for i,(d,n,t) in enumerate(CH):
    s=D(d); end=s+datetime.timedelta(days=12); close=s-datetime.timedelta(days=2)
    tt=t.replace(",","\\,").replace(";","\\;")
    desc=f"{tt} 12 days\\, one job a day\\, with your squad of five dads. Squad sign ups close {close.strftime('%a %b')} {close.day}."
    ev.append("\r\n".join(["BEGIN:VEVENT",f"UID:doty-summit-2027-{i+1:02d}@doty.media","DTSTAMP:20261217T000000Z",
      f"DTSTART;VALUE=DATE:{s:%Y%m%d}",f"DTEND;VALUE=DATE:{end:%Y%m%d}",f"SUMMARY:Dad Challenge {i+1}: 12 Days\\, {n}",
      f"DESCRIPTION:{desc}","TRANSP:TRANSPARENT","BEGIN:VALARM","ACTION:DISPLAY",f"DESCRIPTION:Tomorrow: 12 Days\\, {n}","TRIGGER:-PT6H","END:VALARM","END:VEVENT"]))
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
print('ok', len(CH))
