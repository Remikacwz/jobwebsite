import { useEffect, useRef, useState } from 'react';

/**
 * 主题 1：「水木生长 · 立体紫金叶脉与开卷光片」
 * Directly inspired by the official 「Offer 水木观畴」 Logo (open book pages framing an
 * ascending branching plum stem), rendered as a multi-plane luminous glass-petal sculpture
 * over a deep velvet plum canvas (#14091D -> #29113B):
 * - 3 staggered depth layers responding smoothly to pointer parallax on Desktop (zero React re-renders)
 * - Slow breathing petal unfold + liquid champagne-gold light pulses traveling up the growth veins
 * - Re-triggers a golden vein surge (`pulseSeq`) whenever the user switches career tracks
 * - Auto-pauses cleanly off-screen & on hidden tabs; renders a crisp compact crown on Mobile/Tablet.
 */
export function WaterwoodGrowthBackdrop({ pulseSeq = 0 }: { pulseSeq?: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const backPlaneRef = useRef<HTMLDivElement>(null);
  const midPlaneRef = useRef<HTMLDivElement>(null);
  const frontPlaneRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  // Off-screen + hidden-tab automatic pause
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let inView = true;
    const sync = () => setPaused(!inView || document.hidden);

    const io = new IntersectionObserver(
      (entries) => {
        inView = Boolean(entries[0]?.isIntersecting);
        sync();
      },
      { threshold: 0.02 }
    );
    io.observe(el);
    document.addEventListener('visibilitychange', sync);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  // Desktop-only 3-plane optical parallax (zero React re-renders, stops when settled)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const hero = host.parentElement;
    if (!hero) return;

    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let rafId = 0;

    function tick() {
      cx += (tx - cx) * 0.075;
      cy += (ty - cy) * 0.075;
      if (backPlaneRef.current) {
        backPlaneRef.current.style.transform = `translate3d(${(cx * -12).toFixed(1)}px, ${(cy * -8).toFixed(1)}px, 0)`;
      }
      if (midPlaneRef.current) {
        midPlaneRef.current.style.transform = `translate3d(${(cx * 16).toFixed(1)}px, ${(cy * 11).toFixed(1)}px, 0)`;
      }
      if (frontPlaneRef.current) {
        frontPlaneRef.current.style.transform = `translate3d(${(cx * 28).toFixed(1)}px, ${(cy * 18).toFixed(1)}px, 0)`;
      }
      if (Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    }

    function onMove(e: PointerEvent) {
      if (!hero) return;
      const r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
      ty = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    function onLeave() {
      tx = 0;
      ty = 0;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    hero.addEventListener('pointermove', onMove, { passive: true });
    hero.addEventListener('pointerleave', onLeave);
    return () => {
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`ww-backdrop ${paused ? 'is-paused' : ''}`}
      aria-hidden="true"
    >
      {/* Plane 1: Deep Velvet Plum & Champagne Volumetric Glow */}
      <div ref={backPlaneRef} className="ww-plane ww-plane-back">
        <div className="ww-glow ww-glow-plum" />
        <div className="ww-glow ww-glow-orchid" />
        <div className="ww-glow ww-glow-gold" />
      </div>

      {/* Subtle architectural fine grid etched into the dark velvet */}
      <div className="ww-velvet-grid" />

      {/* Plane 2: Signature Layered Open-Book & Botanical Plum Glass-Petal Sculpture */}
      <div ref={midPlaneRef} className="ww-plane ww-plane-mid">
        <svg
          className="ww-sculpture-svg"
          viewBox="0 0 1200 760"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            {/* Translucent Sculpted Glass Petal Gradients */}
            <linearGradient id="wwPetalLeft" x1="18%" y1="12%" x2="72%" y2="92%">
              <stop offset="0%" stopColor="#B86AC6" stopOpacity="0.34" />
              <stop offset="48%" stopColor="#83358E" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#260F38" stopOpacity="0.06" />
            </linearGradient>

            <linearGradient id="wwPetalRight" x1="88%" y1="6%" x2="36%" y2="90%">
              <stop offset="0%" stopColor="#E6C27A" stopOpacity="0.32" />
              <stop offset="36%" stopColor="#A24EB0" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#2A103E" stopOpacity="0.06" />
            </linearGradient>

            <linearGradient id="wwPetalLower" x1="50%" y1="30%" x2="88%" y2="85%">
              <stop offset="0%" stopColor="#83358E" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1D0B2B" stopOpacity="0.04" />
            </linearGradient>

            <linearGradient id="wwRimGold" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(230, 194, 122, 0.04)" />
              <stop offset="45%" stopColor="rgba(230, 194, 122, 0.56)" />
              <stop offset="100%" stopColor="rgba(218, 162, 232, 0.72)" />
            </linearGradient>

            <linearGradient id="wwVeinPulse" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(230, 194, 122, 0)" />
              <stop offset="50%" stopColor="#F3D695" />
              <stop offset="85%" stopColor="#D78EE3" />
              <stop offset="100%" stopColor="rgba(215, 142, 227, 0)" />
            </linearGradient>

            <filter id="wwSoftGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Architectural Curved Folio Spine Arcs */}
          <path
            className="ww-arc-orbit"
            d="M 140 650 Q 600 470 1060 650"
            stroke="rgba(230, 194, 122, 0.16)"
            strokeWidth="1"
          />
          <path
            className="ww-arc-orbit"
            d="M 210 700 Q 600 545 990 700"
            stroke="rgba(184, 106, 198, 0.14)"
            strokeWidth="1"
          />

          {/* Sculpted Glass Petals echoing the exact 「Offer 水木观畴」 open-book + ascending leaf geometry */}
          <g className="ww-petal-group ww-petal-breathe-a">
            {/* Left sweeping book-leaf wing */}
            <path
              d="M 600 618 C 460 545, 315 548, 225 578 C 242 365, 378 195, 586 150 C 515 245, 505 330, 560 400 C 495 362, 430 315, 372 308 C 446 355, 518 418, 562 496 C 482 475, 345 480, 232 522 C 350 502, 495 516, 600 618 Z"
              fill="url(#wwPetalLeft)"
              stroke="url(#wwRimGold)"
              strokeWidth="1.2"
            />
          </g>

          <g className="ww-petal-group ww-petal-breathe-b">
            {/* Upper-right ascending flagship leaf */}
            <path
              d="M 600 618 C 675 512, 702 428, 650 342 C 708 282, 775 242, 855 215 C 765 268, 710 316, 675 375 C 768 370, 848 398, 916 440 C 958 295, 976 168, 985 72 C 835 128, 678 165, 616 276 C 584 334, 622 410, 612 486 C 608 532, 602 578, 600 618 Z"
              fill="url(#wwPetalRight)"
              stroke="url(#wwRimGold)"
              strokeWidth="1.35"
            />
          </g>

          <g className="ww-petal-group ww-petal-breathe-c">
            {/* Lower-right open folio wing */}
            <path
              d="M 600 618 C 728 548, 868 548, 978 584 C 956 490, 910 422, 818 392 C 735 366, 668 415, 646 476 C 630 522, 615 572, 600 618 Z"
              fill="url(#wwPetalLower)"
              stroke="rgba(230, 194, 122, 0.34)"
              strokeWidth="1.1"
            />
          </g>

          {/* Luminous Ascending Growth Veins (Directly mirrors the negative-space ascending path in the Logo) */}
          <path
            d="M 600 618 C 635 515, 636 420, 586 332 C 542 252, 578 175, 658 104"
            stroke="rgba(230, 194, 122, 0.28)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M 615 415 C 668 345, 745 275, 868 205"
            stroke="rgba(218, 162, 232, 0.25)"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M 594 468 C 530 398, 456 346, 368 308"
            stroke="rgba(218, 162, 232, 0.22)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          {/* Flowing Liquid-Gold Light Pulses climbing the veins */}
          <path
            key={`main_vein_${pulseSeq}`}
            className="ww-vein-flow ww-vein-flow-1"
            d="M 600 618 C 635 515, 636 420, 586 332 C 542 252, 578 175, 658 104"
            stroke="url(#wwVeinPulse)"
            strokeWidth="2.6"
            strokeLinecap="round"
            filter="url(#wwSoftGlow)"
          />
          <path
            key={`right_vein_${pulseSeq}`}
            className="ww-vein-flow ww-vein-flow-2"
            d="M 615 415 C 668 345, 745 275, 868 205"
            stroke="url(#wwVeinPulse)"
            strokeWidth="2.1"
            strokeLinecap="round"
            filter="url(#wwSoftGlow)"
          />
          <path
            key={`left_vein_${pulseSeq}`}
            className="ww-vein-flow ww-vein-flow-3"
            d="M 594 468 C 530 398, 456 346, 368 308"
            stroke="url(#wwVeinPulse)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Glowing Origin Spine Seed */}
          <circle cx="600" cy="618" r="5" fill="#F3D695" opacity="0.85" filter="url(#wwSoftGlow)" />
          <circle cx="600" cy="618" r="14" stroke="rgba(230, 194, 122, 0.35)" strokeWidth="1" className="ww-seed-ring" />
        </svg>
      </div>

      {/* Plane 3: Subtle Rising Champagne-Gold Light Motes (Poetic Pollen, Not Spiderwebs) */}
      <div ref={frontPlaneRef} className="ww-plane ww-plane-front">
        {[
          { left: '16%', bottom: '18%', delay: '0s', dur: '9s', size: 3 },
          { left: '28%', bottom: '32%', delay: '2.4s', dur: '11s', size: 2.5 },
          { left: '42%', bottom: '14%', delay: '1.2s', dur: '10s', size: 3.5 },
          { left: '56%', bottom: '24%', delay: '3.6s', dur: '12s', size: 2.5 },
          { left: '68%', bottom: '16%', delay: '0.8s', dur: '9.5s', size: 3 },
          { left: '78%', bottom: '36%', delay: '4.1s', dur: '11.5s', size: 2.5 },
          { left: '86%', bottom: '22%', delay: '1.9s', dur: '10.5s', size: 3 },
          { left: '22%', bottom: '52%', delay: '3.1s', dur: '13s', size: 2 },
          { left: '74%', bottom: '56%', delay: '0.5s', dur: '12.5s', size: 2.5 },
          { left: '50%', bottom: '44%', delay: '2.8s', dur: '11s', size: 2 },
        ].map((m, i) => (
          <i
            key={i}
            className="ww-mote"
            style={{
              left: m.left,
              bottom: m.bottom,
              width: m.size,
              height: m.size,
              animationDelay: m.delay,
              animationDuration: m.dur,
            }}
          />
        ))}
      </div>

      {/* Subtle 2% Film Grain Texture Over Velvet */}
      <div className="ww-grain" />
    </div>
  );
}
