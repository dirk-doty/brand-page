(function(){
/* The Summit page for a dad who already owns 52 Saturday Mornings (23 Dec 2026). He comes from an email, so a Yes never charges a card by itself:
   it opens Stripe's order form on a sheet over the page (api/summit-checkout.js). When he has paid, Stripe sends him back here with done and
   session_id in the address, and the page shows his last screen. */
var d=document, H=d.documentElement, u=new URLSearchParams(location.search);
var PK='pk_live_51QbpzxRSkOmNEmox1rTmAqyBXmlkitOB95mKoYkFklYOS7EmQCvVQpTShwI9wlU6jiPQNBGrKZu6hPtSkpgwlAct003qsPQO4q';
/* Funnel steps for PostHog. No name or email. */
function cap(n,p){try{if(window.posthog&&posthog.capture)posthog.capture(n,p||{});}catch(e){}}

/* His last screen. The words are the ones his order page (/start) uses for the same two offers. */
var IN={summit:{eb:'DOTY Summit \u00b7 founding\u00a0member',h:['Your 2027','is set.'],p:'All 13 Dad Challenges are yours. Challenge\u00a01 starts Sat Jan\u00a09, and sign ups close Thu Jan\u00a07. We\u2019ll email you everything you need before it\u00a0starts.'},
        monthly:{eb:'DOTY Summit \u00b7 monthly',h:['You\u2019re in','for 2027.'],p:'Challenge\u00a01 starts Sat Jan\u00a09, and sign ups close Thu Jan\u00a07. We\u2019ll email you everything you need before it\u00a0starts. Your next $47 is on Sat Feb\u00a06, when Challenge\u00a02 starts. You can cancel any time at\u00a0'}};
var shown=false;
function plain(){if(shown)return;shown=true;H.classList.remove('chk');}
function youreIn(offer){
  if(shown)return;shown=true;
  var w=IN[offer]||IN.summit, h=d.getElementById('inh'), p=d.getElementById('inp');
  d.getElementById('ineb').textContent=w.eb;
  h.textContent='';
  var a=d.createElement('span');a.className='nw';a.textContent=w.h[0];
  var b=d.createElement('span');b.className='nw';var em=d.createElement('em');em.textContent=w.h[1];b.appendChild(em);
  h.appendChild(a);h.appendChild(d.createTextNode(' '));h.appendChild(b);
  p.textContent=w.p;
  if(offer==='monthly'){var m=d.createElement('a');m.href='/manage';m.textContent='doty.media/manage';p.appendChild(m);p.appendChild(d.createTextNode('.'));}
  d.getElementById('okbar').hidden=false;
  H.classList.add('done');H.classList.remove('chk');window.scrollTo(0,0);
  var k='doty_summit_form_'+sid;
  try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');}catch(e){}
  cap('summit order placed',{offer:offer,form:true});
}
var sid=u.get('session_id')||'', back=u.get('done');
if(/^cs_[A-Za-z0-9_]+$/.test(sid)&&IN[back]){
  /* Stripe only sends him back once the form is finished. We still ask our server, so a link that was never paid shows the page and no thanks.
     If our server can't answer in six seconds, he gets his last screen: telling a dad who paid that he didn't is the worse mistake. */
  var slow=setTimeout(function(){youreIn(back);},6000);
  fetch('/api/summit-checkout?session_id='+encodeURIComponent(sid))
    .then(function(r){return r.json();})
    .then(function(j){clearTimeout(slow);if(j&&j.status==='complete'&&IN[j.offer])youreIn(j.offer);else if(j&&(j.status==='open'||j.status==='expired'||j.status==='none'))plain();else youreIn(back);},
          function(){clearTimeout(slow);youreIn(back);});
}else plain();

/* The order sheet. */
/* A Vercel preview is for looking. Stripe posts paid orders to the live site only, so the sheet says where to order. */
var PREVIEW=/\.vercel\.app$/.test(location.hostname);
if(PREVIEW){var pv=d.createElement('p');pv.className='pay-pv';pv.textContent='Preview. Order on the live page.';var pin=d.querySelector('#pay .pay-in');pin.insertBefore(pv,pin.firstChild);}
var all=d.querySelectorAll('.yes[data-offer]'), pay=d.getElementById('pay');
var co=null, stripeObj=null, turn=0, pushed=false, from=null;
/* A note goes right under the buttons he tapped, top or bottom. */
var MAIL='howdy@doty.media';
function say(y,parts){var box=y.closest('.hero-c,.box'), m=box&&box.querySelector('.ymsg'); if(!m)return; m.textContent='';
  parts.forEach(function(t){if(t===MAIL){var a=d.createElement('a');a.href='mailto:'+MAIL;a.textContent=MAIL;m.appendChild(a);}else m.appendChild(d.createTextNode(t));});
  m.hidden=false; m.scrollIntoView({block:'center'});}
function quiet(){d.querySelectorAll('.ymsg').forEach(function(m){m.hidden=true;});}
/* Stripe's script is asked for once, and every tap waits on that one request: a browser holds a second request for the same address behind the
   first (seen in Chromium, 23 Dec 2026), so asking twice gains nothing. If the browser gives up on it, the next tap asks again. */
var sLoad=null;
function loadStripe(){
  if(window.Stripe)return Promise.resolve();
  if(sLoad)return sLoad;
  sLoad=new Promise(function(ok,no){var s=d.createElement('script');s.src='https://js.stripe.com/v3/';s.onload=function(){ok();};s.onerror=function(){sLoad=null;try{s.remove();}catch(e){}no(new Error('stripe'));};d.head.appendChild(s);});
  return sLoad;
}
function hide(){
  turn++;
  if(co){try{co.destroy();}catch(e){}co=null;}
  if(pay.hidden)return;
  pay.hidden=true;H.classList.remove('paying');
  if(from){try{from.focus({preventScroll:true});}catch(e){}}
}
/* Back on the sheet, his phone's own Back and Esc all close it and leave him on the page where he was. */
function shut(){if(pushed){pushed=false;try{history.back();return;}catch(e){}}hide();}
window.addEventListener('popstate',function(){pushed=false;hide();});
d.addEventListener('keydown',function(e){if(e.key==='Escape'&&!pay.hidden)shut();});
d.getElementById('payx').addEventListener('click',shut);
/* The browser can bring this page back just as he left it (he pressed Back from another page). Stripe's form can't live through that, so the sheet closes and a tap opens a new one. */
window.addEventListener('pageshow',function(e){if(e.persisted&&!pay.hidden){pushed=false;hide();}});
function show(y){
  var offer=y.getAttribute('data-offer'), card=y.closest('.opt'), mine=++turn, late, order;
  quiet();from=y;d.getElementById('payform').textContent='';
  /* The sheet names his pick in the card's own words, and its terms in the page's own lines. */
  d.getElementById('payn').textContent=card.querySelector('.pl').textContent;
  d.getElementById('payp').textContent=card.querySelector('.price b,.price2 b').textContent;
  d.getElementById('payr').textContent=card.querySelector('.per').textContent;
  var t=d.getElementById('payt'), lines=y.closest('.hero-c,.box').querySelectorAll('.fine:not(.ymsg)')[0].querySelectorAll('span');
  t.textContent='';
  (offer==='summit'?[lines[0]]:[lines[1],lines[2]]).forEach(function(s,i){if(!s)return;if(i)t.appendChild(d.createTextNode(' '));t.appendChild(s.cloneNode(true));});
  pay.hidden=false;pay.scrollTop=0;H.classList.add('paying');
  try{history.pushState({dotyPay:1},'');pushed=true;}catch(e){pushed=false;}
  try{d.getElementById('payx').focus({preventScroll:true});}catch(e){}
  cap('summit form opened',{offer:offer});
  /* Stripe doesn't tell the page when our server couldn't open the order: it fills the box with "Something went wrong" (found on the sales page,
     22 Dec 2026). So the page watches too. When our server or Stripe can't start a form in 10 seconds, the sheet closes and he gets a plain note.
     The 10 seconds count from his tap, so a Stripe script that never arrives (a weak signal) can't leave him on an empty sheet. */
  var failed=false;
  function noForm(){
    clearTimeout(late); if(mine!==turn||failed)return; failed=true;
    /* Our previews hold no Stripe key, so the form can't open there. The sheet stays up with a box that says so, and the rest of it can be looked at. */
    if(PREVIEW){if(co){try{co.destroy();}catch(e){}co=null;}var st=d.createElement('p');st.className='pay-stand';st.textContent='Stripe\u2019s order form opens here on the live page. A preview can\u2019t open it.';var pf=d.getElementById('payform');pf.textContent='';pf.appendChild(st);return;}
    cap('summit form failed',{offer:offer});
    shut();
    setTimeout(function(){say(y,['The order form didn\u2019t open, and we didn\u2019t charge you. Tap the button again, or email ',MAIL,' and we\u2019ll make you a founding member.']);},60);
  }
  late=setTimeout(noForm,10000);
  loadStripe().then(function(){
    if(mine!==turn)return null; /* the script came after the sheet closed: no order is opened for a sheet nobody is looking at */
    stripeObj=stripeObj||window.Stripe(PK);
    order=fetch('/api/summit-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({offer:offer})})
      .then(function(r){if(!r.ok)throw new Error('checkout');return r.json();})
      .then(function(j){if(!j||!j.clientSecret)throw new Error('checkout');return j.clientSecret;});
    order.catch(noForm); /* our own server said no: tell him now, without waiting on Stripe */
    return stripeObj.initEmbeddedCheckout({fetchClientSecret:function(){return order;}});
  }).then(function(c){
    if(!c)return;
    if(mine!==turn){try{c.destroy();}catch(e){}return;} /* too late: the sheet is closed */
    co=c;c.mount('#payform');
    return order.then(function(){clearTimeout(late);});
  }).catch(noForm);
}
all.forEach(function(y){y.addEventListener('click',function(){if(pay.hidden)show(y);});});
/* Stripe's script is fetched while he reads, so the form opens sooner after his tap. Not on his last screen, and not on a preview. */
function early(){if(shown&&!H.classList.contains('done')&&!PREVIEW&&pay.hidden)loadStripe().catch(function(){});}
if(d.readyState==='complete')setTimeout(early,1500);else window.addEventListener('load',function(){setTimeout(early,1500);});
})();
