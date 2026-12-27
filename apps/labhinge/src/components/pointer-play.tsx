'use client';

import { useEffect } from 'react';

/**
 * Home page only: a faint light follows the mouse across [data-spot], and
 * [data-magnet] buttons lean a few pixels towards it. Nothing on touch
 * screens, or for people who ask their device for less motion.
 */
export function PointerPlay() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const spots = document.querySelectorAll<HTMLElement>('[data-spot]');
    const magnets = document.querySelectorAll<HTMLElement>('[data-magnet]');
    const move = (e: PointerEvent) => {
      for (const el of spots) {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--x', `${e.clientX - r.left}px`);
        el.style.setProperty('--y', `${e.clientY - r.top}px`);
      }
      for (const el of magnets) {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const near = Math.abs(dx) < r.width / 2 + 24 && Math.abs(dy) < r.height / 2 + 24;
        el.style.translate = near ? `${dx * 0.12}px ${dy * 0.2}px` : '';
      }
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
  return null;
}
