import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export default function Navbar({ solid = false }) {
  const [scrolled, setScrolled] = useState(false);
  // Section anchors live on the home page; prefix them with "/" when rendered elsewhere (e.g. /privacy).
  const onHome = useLocation().pathname === '/';
  const anchor = (id) => (onHome ? `#${id}` : `/#${id}`);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 80);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
      solid || scrolled ? 'bg-doty-green/[0.97] backdrop-blur-sm shadow-lg' : 'bg-transparent'}`
      }>
      
      {/* Orange top border */}
      <div className="h-1 bg-doty-orange w-full" />
      
      <nav aria-label="Primary" className="flex items-center justify-between px-6 md:px-8 lg:px-12 py-4">
        {/* Left nav */}
        <div className="flex-1 flex items-center gap-5 min-[1152px]:gap-6 hidden lg:flex">
          <a href="/saturdays" className="font-body text-[11px] min-[1152px]:text-[13px] tracking-[0.14em] uppercase text-white/80 hover:text-doty-orange-light transition-colors whitespace-nowrap">
            52 Saturday Mornings
          </a>
          <a href="/gear" className="font-body text-[11px] min-[1152px]:text-[13px] tracking-[0.14em] uppercase text-white/80 hover:text-doty-orange-light transition-colors whitespace-nowrap">
            Gear We Like
          </a>
        </div>

        {/* Logo */}
        <a href="https://doty.media" aria-label="Dad of the Year home" className="flex items-center justify-center">
          <img
            src="/images/logo-dark.png"
            alt=""
            width={120}
            className="w-24 lg:w-[120px] h-auto"
            style={{ filter: 'brightness(0) invert(1)' }} />
        </a>

        {/* Right nav */}
        <div className="flex-1 flex items-center justify-end gap-5 min-[1152px]:gap-6 hidden lg:flex">
          <a href={anchor('mission')} className="font-body text-[11px] min-[1152px]:text-[13px] tracking-[0.14em] uppercase text-white/80 hover:text-doty-orange-light transition-colors whitespace-nowrap">
            Mission
          </a>
          <a href={anchor('shows')} className="font-body text-[11px] min-[1152px]:text-[13px] tracking-[0.14em] uppercase text-white/80 hover:text-doty-orange-light transition-colors whitespace-nowrap">DOTY SHOWS

          </a>
          <a
            href={anchor('sponsorships')} className="bg-doty-orange-button text-doty-green font-body text-[11px] min-[1152px]:text-[13px] tracking-[0.14em] uppercase px-3 lg:px-4 py-2 hover:bg-white transition-colors whitespace-nowrap">BRAND SPONSORSHIPS



          </a>
        </div>

        {/* Mobile logo only right side */}
        <a href="/saturdays" className="lg:hidden bg-doty-orange-button text-doty-green font-body text-[10px] tracking-[0.06em] min-[400px]:tracking-[0.1em] uppercase px-2.5 min-[400px]:px-3 py-1.5 whitespace-nowrap">
          52 Saturday Mornings
        </a>
      </nav>
    </header>);

}
