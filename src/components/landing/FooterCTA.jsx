import { useState, useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

// Sent with each signup so the person's Kit record says exactly what they agreed to, and when (api/join.js adds the time).
// Update these dates whenever the Terms of Use or Privacy Policy effective date changes.
const CONSENT_RECORD = {
  consent: 'By joining, you agree to receive emails from Dad of the Year and to our Terms of Use. Unsubscribe anytime. See our Privacy Policy.',
  terms_effective: '2026-10-01',
  privacy_effective: '2026-12-21',
};

export default function FooterCTA() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [unsubscribed, setUnsubscribed] = useState(false); // he left the list before, so Kit won't email him yet
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef(null);
  const honeypotRef = useRef(null);
  const isInView = useInView(ref, { once: true, margin: '-100px' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // _gotcha is the spam trap below: only bots fill it in, and api/join.js drops those quietly.
        body: JSON.stringify({ email, ...CONSENT_RECORD, _gotcha: honeypotRef.current?.value ?? '' }),
      });
      if (res.ok) {
        const answer = await res.json().catch(() => ({}));
        setUnsubscribed(answer.active === false);
        setSubmitted(true);
      } else {
        setError('Something went wrong. Please try again.');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="join" ref={ref} className="bg-doty-green">
      {/* Orange top border */}
      <div className="h-1.5 bg-doty-orange" />

      <div className="px-6 md:px-16 max-w-7xl mx-auto pt-14 md:pt-20">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 1 }}
        >
          <span className="font-body text-doty-orange-light text-xs tracking-[0.2em] uppercase block mb-8">Join the Movement</span>

          <h2 className="font-display text-doty-gold text-3xl min-[360px]:text-4xl md:text-7xl font-bold leading-tight mb-6">
            Let’s Help Dads<br />Everywhere Avoid<br />the Pain of Regret.
          </h2>

          <p className="font-body text-white/60 text-lg max-w-xl mb-16 leading-relaxed">
            Be first to know when National Parks Hunt drops, get early membership access, and join a brotherhood of dads building their legacy.
          </p>

          {!submitted && (
            <form onSubmit={handleSubmit} className="max-w-xl">
              {/* Spam trap: invisible to people and screen readers, unreachable by keyboard */}
              <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
                <input ref={honeypotRef} type="text" name="_gotcha" tabIndex={-1} autoComplete="off" />
              </div>
              {/* Phones: the field gets its own line, so a long email fits, with the button under it at the same width */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-4 sm:border-b-2 sm:border-white/20 sm:pb-4 sm:focus-within:border-doty-orange transition-colors duration-300">
                <label htmlFor="join-email" className="sr-only">Email address</label>
                <input
                  id="join-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Your email address"
                  className="w-full sm:w-auto sm:flex-1 min-w-0 bg-transparent font-body text-lg text-white placeholder:text-white/60 rounded-none border-b-2 border-white/20 pb-3 focus:border-doty-orange focus:outline-none transition-colors duration-300 sm:border-0 sm:pb-0"
                  required
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center justify-center gap-2 bg-doty-orange-button text-doty-green font-body text-sm tracking-[0.1em] uppercase px-5 py-3.5 sm:py-2.5 hover:bg-white hover:text-doty-green transition-all duration-300 whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-doty-orange-button"
                >
                  Join Free <ArrowRight className="w-4 h-4" aria-hidden="true" focusable="false" />
                </button>
              </div>
              <p className="font-body text-white/60 text-xs mt-3 tracking-wide">
                No spam. Just tools, inspiration, and community for dads.
              </p>
              <p className="font-body text-white/60 text-xs mt-2 tracking-wide">
                By joining, you agree to receive emails from Dad of the Year and to our{' '}
                <a href="/terms" className="underline underline-offset-2 text-white/80 hover:text-white transition-colors">Terms of Use</a>.
                Unsubscribe anytime. See our{' '}
                <a href="/privacy" className="underline underline-offset-2 text-white/80 hover:text-white transition-colors">Privacy Policy</a>.
              </p>
            </form>
          )}

          {/* Persistent live region so screen readers announce the result of the submit */}
          <div role="status" aria-live="polite">
            {submitted && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`inline-block max-w-xl border border-doty-orange/40 py-4 ${unsubscribed ? 'px-4 min-[360px]:px-5 sm:px-8' : 'px-8'}`}
              >
                {unsubscribed ? (
                  <p className="font-display text-white text-xl">
                    <span className="whitespace-nowrap">Almost there.</span>{' '}
                    <span className="whitespace-nowrap">Email <a href="mailto:howdy@doty.media" className="underline underline-offset-4 decoration-1 hover:text-doty-gold transition-colors">howdy@doty.media</a></span>{' '}
                    <span className="whitespace-nowrap">and we’ll send you a link</span>{' '}
                    <span className="whitespace-nowrap">to get on the list.</span>
                  </p>
                ) : (
                  <p className="font-display text-white text-xl"><span className="whitespace-nowrap">You’re in.</span>{' '}<span className="whitespace-nowrap">Watch your inbox.</span></p>
                )}
              </motion.div>
            )}
            {error && <p className="font-body text-red-300 text-xs mt-2">{error}</p>}
          </div>
        </motion.div>
      </div>
    </section>
  );
}