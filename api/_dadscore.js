// The Dad Score: the 12 questions, word for word from the ScoreApp scorecard (copied 16 Dec 2026).
// Every answer scores its place in the list: the first 0, the second 1, the third 2, the fourth 3.
// Questions 1 to 4 are Your fuse, 5 to 8 Your time, 9 to 12 Your corner. Each section is out of 12,
// the total out of 36, and each percent is rounded, as ScoreApp did.
// public/dadscore.html carries the same list for the page. Keep the two the same.

export const SECTIONS = [
  { key: 'f', name: 'Your fuse' },
  { key: 'm', name: 'Your time' },
  { key: 'c', name: 'Your corner' },
];

export const QUESTIONS = [
  { s: 'f', q: "You tell them the tablet's done for the day. What usually happens?", a: [
    "It turns into a fight, I end up yelling, and we're both upset.",
    'They melt down, I give in within five minutes.',
    "They're initially upset, but I hold the line and stay calm.",
    'We stop at the end of the show, same time every night. Most nights it goes fine.'] },
  { s: 'f', q: "You're running late and nobody's ready. What usually happens?", a: [
    "I get overwhelmed and yell. We're late anyway.",
    'I give up and do it all myself, and we leave frustrated.',
    'I stay calm and give clear steps.',
    'We set up the night before and I allow extra time. Leaving late is rare.'] },
  { s: 'f', q: "You've had a rough day and you walk through the door. What usually happens?", a: [
    "I'm very tense, and I snap at the first noise.",
    "I'm drained. I check out on my phone and miss the first hour.",
    'I take a few minutes in the car to shake it off, then I walk in.',
    'I leave work at the door. I walk in happy to see them with a big smile.'] },
  { s: 'f', q: 'When you do lose it, what happens next?', a: [
    'I stay mad. The house is tense all night.',
    'I cool off and we move on, but we never talk about it.',
    'I feel bad about it and say sorry later.',
    'I go back once things are calm, own it, and give them a hug.'] },
  { s: 'm', q: 'Who plans the things you do with your kids?', a: [
    'Nobody. We wing it, and most weekends slip by.',
    'Mostly their mom.',
    'Mom and I both contribute. We have fun.',
    "I block off a dedicated time every week for a special adventure. They can't wait!"] },
  { s: 'm', q: 'On a normal weekend, how much of it is outside with the kids?', a: [
    "Not much. We're mostly inside, and the screens are on.",
    "An hour or two, if the weather's good.",
    'A good outing. A park, a trail, the yard.',
    'Most of both days. They come home dirty and worn out. They love it!'] },
  { s: 'm', q: 'When did you last take the kids on a trip, even a weekend away?', a: [
    "I can't remember. We keep saying we will.",
    'Once a year, if work allows.',
    'A few times a year. A weekend at the lake counts.',
    "We've got two on the calendar now. They ask about them every day!"] },
  { s: 'm', q: 'At dinner time, where are the screens?', a: [
    "Everyone's glued to a screen, including me.",
    'My phone is out for work. I tell them to put theirs away.',
    'Put away most nights, and we talk.',
    'Phones stay in the other room and the TV is off. Dinner is our family time, and we laugh and connect.'] },
  { s: 'c', q: 'Do you have hobbies you share with your kids?', a: [
    "No. I don't have time for hobbies.",
    'A little. I sit with them and watch their favorite show.',
    'Yes. We have our favorite hiking trail we do often.',
    'We build Legos, we barbecue, and go fishing every Saturday morning. I love passing on my interests!'] },
  { s: 'c', q: "Is there another dad you'd text on a bad night?", a: [
    'No. I wish there was.',
    "There's one, but we rarely talk.",
    "Yes. We're close. It helps us not feel alone as dads.",
    'We have a group chat. We check on each other three or four times a week. We get the kids together too.'] },
  { s: 'c', q: 'When your partner is stressed, do you step in before she asks?', a: [
    'Rarely. It causes tension.',
    'Sometimes, if I notice.',
    'Most of the time. I take the kids. She gets a break.',
    "I'm three steps ahead. She knows I've got her back."] },
  { s: 'c', q: 'When another dad is struggling, do you offer to help?', a: [
    "I miss it. I'm so slammed.",
    "I notice, but I don't say anything.",
    'I check in. A text or a call.',
    'I show up. We talk it out, or I take his kids for an afternoon.'] },
];

// The three band lines, word for word as locked on 12 Nov 2026.
export function bandFor(pct) {
  if (pct >= 85) return 'Dad of the Year Territory';
  if (pct >= 61) return "You're a good dad. A few areas to improve.";
  return 'Time to step up. We believe you will!';
}

// answers: 12 numbers, 0 to 3. Returns null if they aren't all there.
export function scoreOf(answers) {
  if (!Array.isArray(answers) || answers.length !== QUESTIONS.length) return null;
  const pts = answers.map((v) => Number(v));
  if (pts.some((v) => !Number.isInteger(v) || v < 0 || v > 3)) return null;
  const sum = { f: 0, m: 0, c: 0 }, max = { f: 0, m: 0, c: 0 };
  QUESTIONS.forEach((q, i) => { sum[q.s] += pts[i]; max[q.s] += 3; });
  const pct = (a, b) => Math.round((a / b) * 100);
  const out = { f: pct(sum.f, max.f), m: pct(sum.m, max.m), c: pct(sum.c, max.c) };
  out.t = pct(sum.f + sum.m + sum.c, max.f + max.m + max.c);
  // Lowest section: ties go to the first in the list, as on the results page.
  let low = 'f';
  for (const k of ['m', 'c']) if (out[k] < out[low]) low = k;
  out.low = low;
  out.lowName = SECTIONS.find((s) => s.key === low).name;
  out.band = bandFor(out.t);
  out.code = pts.join('');
  return out;
}
