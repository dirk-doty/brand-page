/* DOTY: the Meta Pixel for doty.media (dataset "Dad of the Year", 3008122299534568).
   PageView on every page that loads this file. ViewContent on the sales page. One Purchase per order on the thank-you page, matched to the server Purchase by the Stripe session id.
   The scorecard on ScoreApp carries the same Pixel and sends Lead and CompleteRegistration from there. */
(function () {
  if (window.fbq) return;
  /* Our own review links never reach the Pixel (4 Dec 2026). */
  try { if (/[?&](review|internal)=1(&|$)/.test(location.search) || localStorage.getItem('doty-internal') === '1') return; } catch (e) {}
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
    t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  var PIXEL = '3008122299534568';
  var path = location.pathname.replace(/\/$/, '').replace(/\.html$/, '');
  var q = new URLSearchParams(location.search);
  var sid = q.get('session_id');
  var buy = (path === '/thanks' || path === '/council' || path === '/summit' || path === '/summit-monthly' || path === '/start') && !/[?&]review=1(&|$)/.test(location.search);
  /* Plain pages: start the Pixel right away. */
  if (!(buy && sid && /^cs_[A-Za-z0-9_]+$/.test(sid))) {
    fbq('init', PIXEL);
    fbq('track', 'PageView');
    if (path === '/deck' || path === '/deck-preview') fbq('track', 'ViewContent', { content_name: 'Dad Shift sales page' });
    if (path === '/saturdays') fbq('track', 'ViewContent', { content_name: '52 Saturday Mornings sales page', value: 29, currency: 'USD' });
    if (buy) { try { var k0 = 'doty_fb_purchase_' + p(); if (sessionStorage.getItem(k0)) return; sessionStorage.setItem(k0, '1'); } catch (e) {} fbq('track', 'Purchase', order()); }
    return;
  }
  /* Thank-you pages with a Stripe order: ask /api/ours about the order first, then start the Pixel with the buyer's
     details (hashed on our server) so Meta can match the Purchase to a person (11 Dec 2026: Meta flagged Purchases without email).
     /api/ours also says whether it was one of our own test orders (9 Dec 2026) or a free one, and what Stripe charged. */
  var done = false;
  function go(j) {
    if (done) return; done = true;
    if (j && j.ours) { try { localStorage.setItem('doty-internal', '1'); } catch (e) {} return; }
    var ud = (j && j.ud) || {};
    var am = {};
    ['em', 'ph', 'fn', 'ln', 'ct', 'st', 'zp', 'country', 'external_id'].forEach(function (k) { if (typeof ud[k] === 'string' && /^[a-f0-9]{64}$/.test(ud[k])) am[k] = ud[k]; });
    fbq('init', PIXEL, am);
    fbq('track', 'PageView');
    /* A free order (100 percent off code) is not a Purchase (9 Dec 2026). */
    if (j && j.free) return;
    /* DOTY Summit one click (21 Dec 2026): /summit and /summit-monthly send a dad who said yes to /start with s=1 (the $197 year)
       or m=1 (the $47 monthly), and only after Stripe charged him. api/oto.js sends the server Purchase; this is the browser one,
       with the same event id (purchase_summit_ / purchase_monthly_ + session id), so Meta counts each Summit sale once. */
    if (path === '/start') {
      var up = q.get('s') === '1' ? ['summit_', 197, 'DOTY Summit founding member'] : q.get('m') === '1' ? ['monthly_', 47, 'DOTY Summit founding monthly'] : null;
      if (up) {
        var uk = 'doty_fb_purchase_' + up[0] + sid, fresh = true;
        try { if (sessionStorage.getItem(uk)) fresh = false; else sessionStorage.setItem(uk, '1'); } catch (e) {}
        if (fresh) fbq('track', 'Purchase', { value: up[1], currency: 'USD', content_name: up[2] }, { eventID: 'purchase_' + up[0] + sid });
      }
    }
    var o = order();
    /* The Dad Council upsell is its own charge, so its value stays 39; otherwise use what Stripe charged. */
    if (j && p() !== 'council' && typeof j.value === 'number' && j.value > 0) o.value = j.value;
    /* A reload of the thank-you page must not count as a second order. */
    var key = 'doty_fb_purchase_' + (p() === 'council' ? 'council_' : '') + sid;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) {}
    /* Same id as the server event (api/stripe-webhook.js, or api/oto.js for the one click Dad Council), so Meta counts the order once. */
    fbq('track', 'Purchase', o, { eventID: (p() === 'council' ? 'purchase_council_' : 'purchase_') + sid });
  }
  /* If the check is slow, don't lose the order: send it without the extra details after 4 seconds. */
  setTimeout(function () { go(null); }, 4000);
  fetch('/api/ours?session_id=' + encodeURIComponent(sid)).then(function (r) { return r.json(); }).then(go, function () { go(null); });

  /* The Saturday System sends buyers to the offer after checkout first (/summit since 17 Dec 2026, /council before), so its Purchase fires there. */
  function p() { return (path === '/council' || path === '/summit' || path === '/summit-monthly') ? 'all' : (q.get('p') || 'all'); }
  function order() {
    var v = p();
    var o = v === 'phone-talk' ? { value: 19, content_name: 'The Phone Talk' }
      : v === '52' ? { value: 29, content_name: '52 Saturday Mornings' }
      : v === 'both' ? { value: 39, content_name: 'Dad Shift and The Phone Talk' }
      : v === 'all' ? (q.get('r') === '1' ? { value: 41, content_name: '52 Saturday Mornings with bonuses and The Rainy Day' } : { value: 29, content_name: '52 Saturday Mornings with bonuses' })
      : v === 'council' ? { value: 39, content_name: 'The Dad Council' }
      : { value: 29, content_name: 'Dad Shift' };
    o.currency = 'USD';
    return o;
  }
})();
