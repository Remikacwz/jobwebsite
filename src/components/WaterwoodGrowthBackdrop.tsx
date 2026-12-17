import { useEffect, useMemo, useRef, useState } from 'react';

export type HeroTrackTheme = 'all' | 'tech' | 'chip' | 'soe' | 'finance';

const TRACK_INDEX: Record<HeroTrackTheme, number> = {
  all: 0,
  tech: 1,
  chip: 2,
  soe: 3,
  finance: 4,
};

/**
 * 方向 B（高张力升级版）：「日食地平线 · 精密暗金光环」
 * Astronomical Eclipse Horizon & Precision Chronometer Ring
 *
 * Design architecture:
 * - Upper Zenith: pure deep velvet vault backlit by a dramatic volumetric Eclipse Corona
 *   (ZERO cluttered vector lines slicing through the white headline on PC or Mobile!)
 * - Horizon Zone: monumental glowing dark-planet Eclipse Arc cradling the Track Bar & Folio Deck,
 *   rimmed with molten champagne-gold & orchid-plum plasma sweeps + rotating 120-tick Swiss chronometer dial
 * - 5-Track Live Color & Dial Choreography: switching tracks smoothly morphs the corona color temperature,
 *   rotates the precision chronometer ring with spring inertia, and fires an expanding golden shockwave
 * - Desktop: 3-plane optical pointer parallax + real-time specular rim light follow (zero React re-renders)
 * - Mobile: bespoke symmetrical vertical horizon geometry responding to track taps & Folio Deck swipes
 * - Zero battery drain: pure GPU-composited transforms/opacity/strokes + auto-pause off-screen/hidden.
 */
export function WaterwoodGrowthBackdrop({
  trackId = 'all',
  pulseSeq = 0,
  swipeIdx = 0,
}: {
  trackId?: HeroTrackTheme;
  pulseSeq?: number;
  swipeIdx?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const coronaPlaneRef = useRef<HTMLDivElement>(null);
  const horizonPlaneRef = useRef<HTMLDivElement>(null);
  const rimFlareRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  // Precompute precision chronometer tick marks floating cleanly OUTSIDE the r=610 Eclipse Rim (cx=720, cy=960)
  const dialTicks = useMemo(() => {
    const cx = 720;
    const cy = 960;
    const ticks: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      major: boolean;
      medium: boolean;
      angle: number;
    }> = [];
    for (let deg = -64; deg <= 64; deg += 2) {
      const rad = ((deg - 90) * Math.PI) / 180;
      const major = deg % 20 === 0;
      const medium = !major && deg % 10 === 0;
      const rInner = major ? 622 : medium ? 627 : 631;
      const rOuter = major ? 648 : medium ? 643 : 640;
      ticks.push({
        x1: +(cx + rInner * Math.cos(rad)).toFixed(1),
        y1: +(cy + rInner * Math.sin(rad)).toFixed(1),
        x2: +(cx + rOuter * Math.cos(rad)).toFixed(1),
        y2: +(cy + rOuter * Math.sin(rad)).toFixed(1),
        major,
        medium,
        angle: deg,
      });
    }
    return ticks;
  }, []);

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

  // Desktop-only damped 3-plane parallax + specular eclipse rim spotlight follow (zero React re-renders)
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
      if (coronaPlaneRef.current) {
        coronaPlaneRef.current.style.transform = `translate3d(${(cx * -22).toFixed(1)}px, ${(cy * -12).toFixed(1)}px, 0)`;
      }
      if (horizonPlaneRef.current) {
        horizonPlaneRef.current.style.transform = `translate3d(${(cx * 14).toFixed(1)}px, ${(cy * 8).toFixed(1)}px, 0)`;
      }
      if (rimFlareRef.current) {
        // Glide the specular diamond flare smoothly along the curved eclipse rim
        const arcX = cx * 180;
        const arcY = cx * cx * 26;
        rimFlareRef.current.style.transform = `translate3d(${arcX.toFixed(1)}px, ${arcY.toFixed(1)}px, 0)`;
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

  const trackIdx = TRACK_INDEX[trackId] ?? 0;
  // Calibrated precision dial rotation responding to both Track switches and Mobile card swipes
  const dialAngle = (trackIdx - 2) * 9 + swipeIdx * 5;

  return (
    <div
      ref={hostRef}
      data-track={trackId}
      className={`eclipse-backdrop ${paused ? 'is-paused' : ''}`}
      aria-hidden="true"
    >
      {/* Layer 1: Deep Volumetric Liquid-Silk Atmospheric Corona (vivid 5-track color morphing) */}
      <div ref={coronaPlaneRef} className="eclipse-plane eclipse-corona-plane">
        <div className="eclipse-nebula eclipse-nebula-primary" />
        <div className="eclipse-nebula eclipse-nebula-secondary" />
        <div className="eclipse-nebula eclipse-nebula-gold" />
        <div className="eclipse-conic-aurora" />
      </div>

      {/* Subtle Zenith Starfield (Pure atmospheric depth, zero cluttered webs) */}
      <div className="eclipse-zenith-stars">
        {[
          { left: '12%', top: '16%', size: 2, delay: '0s' },
          { left: '24%', top: '26%', size: 2.5, delay: '1.4s' },
          { left: '36%', top: '11%', size: 1.8, delay: '2.7s' },
          { left: '64%', top: '13%', size: 2.2, delay: '0.8s' },
          { left: '78%', top: '22%', size: 2.5, delay: '2.1s' },
          { left: '89%', top: '15%', size: 2, delay: '3.2s' },
          { left: '18%', top: '38%', size: 1.8, delay: '1.9s' },
          { left: '83%', top: '36%', size: 2, delay: '0.4s' },
        ].map((s, i) => (
          <i
            key={i}
            style={{
              left: s.left,
              top: s.top,
              width: s.size,
              height: s.size,
              animationDelay: s.delay,
            }}
          />
        ))}
      </div>

      {/* Layer 2: Monumental Astronomical Eclipse Horizon & Rotating Precision Chronometer Ring */}
      <div ref={horizonPlaneRef} className="eclipse-horizon-stage">
        {/* Expanding Shockwave Pulse fired on every Track Switch / Card Swipe */}
        {pulseSeq > 0 && (
          <div key={`wave_${pulseSeq}`} className="eclipse-shockwave" />
        )}

        {/* Specular Diamond Flare gliding smoothly along the Eclipse Rim */}
        <div ref={rimFlareRef} className="eclipse-rim-flare">
          <span className="eclipse-flare-core" />
          <span className="eclipse-flare-beam-h" />
          <span className="eclipse-flare-beam-v" />
        </div>

        <svg
          className="eclipse-svg"
          viewBox="0 0 1440 760"
          fill="none"
          preserveAspectRatio="xMidYMin slice"
        >
          <defs>
            {/* Dark Planet / Eclipse Sphere Interior */}
            <radialGradient id="ecPlanetFill" cx="50%" cy="6%" r="58%">
              <stop offset="0%" stopColor="var(--ec-planet-rim)" stopOpacity="0.46" />
              <stop offset="26%" stopColor="#1b092b" stopOpacity="0.96" />
              <stop offset="72%" stopColor="#0f0518" stopOpacity="0.99" />
              <stop offset="100%" stopColor="#090310" stopOpacity="1" />
            </radialGradient>

            {/* Vivid Outer Eclipse Rim Stroke */}
            <linearGradient id="ecRimGrad" x1="15%" y1="50%" x2="85%" y2="50%">
              <stop offset="0%" stopColor="var(--ec-accent)" stopOpacity="0" />
              <stop offset="22%" stopColor="var(--ec-accent)" stopOpacity="0.72" />
              <stop offset="44%" stopColor="var(--ec-gold)" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#fff9e8" stopOpacity="1" />
              <stop offset="56%" stopColor="var(--ec-gold)" stopOpacity="0.95" />
              <stop offset="78%" stopColor="var(--ec-accent)" stopOpacity="0.72" />
              <stop offset="100%" stopColor="var(--ec-accent)" stopOpacity="0" />
            </linearGradient>

            {/* Liquid Comet Plasma Sweep */}
            <linearGradient id="ecCometGold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(255, 245, 214, 0)" />
              <stop offset="45%" stopColor="var(--ec-gold)" stopOpacity="0.95" />
              <stop offset="78%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
            </linearGradient>

            <linearGradient id="ecCometViolet" x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="rgba(184, 106, 198, 0)" />
              <stop offset="55%" stopColor="var(--ec-accent-bright)" stopOpacity="0.92" />
              <stop offset="85%" stopColor="var(--ec-gold)" stopOpacity="1" />
              <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
            </linearGradient>

            <filter id="ecGlowWide" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="14" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id="ecGlowSharp" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer Atmospheric Corona Ring (Soft Vivid Halo around Horizon r=610) */}
          <circle
            cx="720"
            cy="960"
            r="618"
            stroke="url(#ecRimGrad)"
            strokeWidth="24"
            opacity="0.46"
            filter="url(#ecGlowWide)"
            className="ec-corona-breathe"
          />

          {/* Calibrated Rotating Precision Chronometer Ring (Floating outside r=610 Eclipse Rim) */}
          <g
            className="ec-dial-rotor"
            style={{
              transform: `rotate(${dialAngle}deg)`,
              transformOrigin: '720px 960px',
            }}
          >
            {/* Outer Dashed Observatory Orbit */}
            <circle
              cx="720"
              cy="960"
              r="666"
              stroke="rgba(243, 214, 149, 0.2)"
              strokeWidth="1"
              strokeDasharray="2 8"
            />
            {/* Secondary Caliper Orbit */}
            <circle
              cx="720"
              cy="960"
              r="648"
              stroke="rgba(218, 162, 232, 0.14)"
              strokeWidth="1"
            />

            {/* Precision Degree Ticks */}
            {dialTicks.map((t, idx) => (
              <line
                key={idx}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={
                  t.major
                    ? 'rgba(255, 232, 168, 0.9)'
                    : t.medium
                    ? 'rgba(246, 216, 140, 0.52)'
                    : 'rgba(232, 214, 246, 0.24)'
                }
                strokeWidth={t.major ? '1.8' : '1'}
                strokeLinecap="round"
              />
            ))}

            {/* Highlighted Golden Vernier Caliper Arc */}
            <path
              d="M 541.9 339.0 A 646 646 0 0 1 898.1 339.0"
              stroke="url(#ecRimGrad)"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.88"
            />
          </g>

          {/* Dark Celestial Eclipse Body (Creates Pure Dramatic Contrast Underneath) */}
          <circle
            cx="720"
            cy="960"
            r="610"
            fill="url(#ecPlanetFill)"
          />

          {/* Subtle Inner Equatorial Ring Inside the Dark Sphere */}
          <circle
            cx="720"
            cy="960"
            r="584"
            stroke="rgba(243, 214, 149, 0.14)"
            strokeWidth="1"
            strokeDasharray="4 10"
          />

          {/* Razor-Sharp Luminous Eclipse Horizon Rim */}
          <circle
            cx="720"
            cy="960"
            r="610"
            stroke="url(#ecRimGrad)"
            strokeWidth="2.8"
            filter="url(#ecGlowSharp)"
          />

          {/* Secondary Inner Specular Glass Rim */}
          <circle
            cx="720"
            cy="960"
            r="604"
            stroke="rgba(255, 248, 230, 0.28)"
            strokeWidth="1"
          />

          {/* Continuous Travelling Liquid-Gold & Orchid Plasma Sweeps Along r=610 Eclipse Edge */}
          <path
            key={`sweep_a_${pulseSeq}`}
            className="ec-comet ec-comet-gold"
            d="M 220.3 610.1 A 610 610 0 0 1 1219.7 610.1"
            stroke="url(#ecCometGold)"
            strokeWidth="4.2"
            strokeLinecap="round"
            filter="url(#ecGlowSharp)"
          />
          <path
            key={`sweep_b_${pulseSeq}`}
            className="ec-comet ec-comet-violet"
            d="M 1219.7 610.1 A 610 610 0 0 0 220.3 610.1"
            stroke="url(#ecCometViolet)"
            strokeWidth="3.2"
            strokeLinecap="round"
            filter="url(#ecGlowSharp)"
          />
        </svg>
      </div>

      {/* Ultra-Fine Velvet Matte Grain */}
      <div className="eclipse-grain" />
    </div>
  );
}
