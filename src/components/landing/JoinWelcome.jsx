import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

export const PLAYBOOK_IMAGE = '/images/b52-product.webp';

// "from=join" shows up in PostHog, so we can count the dads who go from here to the sales page.
// It isn't a utm tag on purpose: that would overwrite the ad that brought him to the site.
const SALES_PAGE = '/saturdays?from=join';

// What the Join Free box turns into once he's joined: a welcome, then 52 Saturday Mornings.
// unsubscribed: he left the list before, so he has to email us before Kit will write to him again.
export default function JoinWelcome({ unsubscribed }) {
  const blockRef = useRef(null);
  const headingRef = useRef(null);
  const reduceMotion = useReducedMotion();

  // The form he was using is gone, so take him (and his screen reader) to the top of what replaced it.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    blockRef.current?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [reduceMotion]);

  return (
    <motion.div
      ref={blockRef}
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className="scroll-mt-24 grid md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-8 lg:gap-10 items-center"
    >
      <div>
        <span className="font-body text-doty-orange-light text-xs tracking-[0.2em] uppercase block mb-4 md:mb-6">Welcome, Dad</span>

        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-doty-gold text-[2.5rem] min-[360px]:text-5xl lg:text-7xl font-bold leading-tight whitespace-nowrap mb-3 md:mb-4 focus:outline-none"
        >
          {unsubscribed ? 'Almost there.' : 'You’re in.'}
        </h2>

        {unsubscribed && (
          <p className="font-display text-white text-xl leading-relaxed mb-8">
            <span className="whitespace-nowrap">Email <a href="mailto:howdy@doty.media" className="underline underline-offset-4 decoration-1 hover:text-doty-gold transition-colors">howdy@doty.media</a></span>{' '}
            <span className="whitespace-nowrap">and we’ll send you a link</span>{' '}
            <span className="whitespace-nowrap">to get on the list.</span>
          </p>
        )}

        {/* Sized by the screen so each sentence stays on its own line at every width */}
        <p className="font-display text-white font-bold leading-snug mb-4 md:mb-5 text-[min(6.9vw,2.5rem)] md:text-[min(3.4vw,2.75rem)]">
          <span className="block whitespace-nowrap">No time to plan Saturday?</span>
          <span className="block whitespace-nowrap">We built the day for you.</span>
        </p>

        <p className="font-display lining-nums [text-wrap:balance] text-white text-lg md:text-xl leading-relaxed max-w-xl mb-7 md:mb-8">
          <strong className="font-bold italic lg:block">52 Saturday Mornings That Will Live Forever</strong> is the playbook that plans every Saturday of the&nbsp;year.
          {' '}<span className="md:block">Every page tells you what to pack and what to&nbsp;do.</span>
        </p>

        <a
          href={SALES_PAGE}
          className="flex sm:inline-flex items-center justify-center gap-2 bg-doty-orange-button text-doty-green font-body text-xs min-[360px]:text-sm tracking-[0.05em] min-[360px]:tracking-[0.1em] uppercase px-3 sm:px-8 py-4 hover:bg-white transition-colors duration-300 whitespace-nowrap"
        >
          Get 52 Saturday Mornings <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" focusable="false" />
        </a>
      </div>

      <a href={SALES_PAGE} tabIndex={-1} aria-hidden="true">
        <img src={PLAYBOOK_IMAGE} alt="" width={1000} height={800} className="w-full h-auto" />
      </a>
    </motion.div>
  );
}
