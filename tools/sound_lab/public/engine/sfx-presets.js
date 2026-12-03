// Sound-effect "kinds". Each one is a recipe: make(r) returns synth params, and r is seeded,
// so rerolling gives a new variation that still sounds like the same kind of thing.
import { rng, range, pick } from './rng.js';

const P = (id, label, hint, make) => ({ id, label, hint, make });
const R = range;

export const SFX_GROUPS = [
  { name: 'Menu & UI', items: [
    P('cursor', 'Cursor move', 'Tiny tick when the selection moves', (r) => ({
      wave: 'square', duty: pick(r, [0.5, 0.25]), freq: R(r, 780, 1000), sustain: 0.008, decay: 0.045 })),
    P('select', 'Select / OK', 'Confirm a choice (two notes up)', (r) => ({
      wave: 'square', duty: 0.5, freq: R(r, 520, 660), arp: [0, pick(r, [5, 7, 12])], arpTime: 0.06, sustain: 0.07, decay: 0.13 })),
    P('back', 'Back / cancel', 'Close a menu (two notes down)', (r) => ({
      wave: 'square', duty: 0.5, freq: R(r, 480, 600), arp: [0, pick(r, [-5, -7])], arpTime: 0.05, sustain: 0.05, decay: 0.12 })),
    P('blip', 'Dialog blip', 'One letter of NPC speech. Reroll for new voices.', (r) => ({
      wave: pick(r, ['square', 'triangle']), duty: pick(r, [0.25, 0.5]), freq: R(r, 200, 520), sustain: 0.012, decay: 0.035 })),
    P('denied', 'Denied', "Can't do that", (r) => ({
      wave: 'square', duty: 0.3, freq: R(r, 120, 170), slide: -0.3, vibDepth: 1, vibRate: 30, sustain: 0.1, decay: 0.12, lp: 2500 })),
  ] },
  { name: 'Combat', items: [
    P('swing', 'Sword swing', 'Whoosh when you press A', (r) => ({
      wave: 'noise', freq: R(r, 5000, 8000), lp: R(r, 400, 650), lpSweep: R(r, 7, 11), hp: 150,
      attack: 0.035, sustain: 0.01, decay: R(r, 0.09, 0.13) })),
    P('hit', 'Sword hit', 'Blade lands on an enemy', (r) => ({
      wave: 'square', duty: 0.4, freq: R(r, 180, 260), slide: -3, noiseMix: 0.7, punch: 0.8, lp: 4500,
      attack: 0.001, sustain: 0.02, decay: R(r, 0.13, 0.19) })),
    P('enemy_hurt', 'Enemy hurt', 'Enemy takes damage', (r) => ({
      wave: 'saw', freq: R(r, 300, 420), slide: -2.5, noiseMix: 0.3, vibDepth: 2, vibRate: 25, sustain: 0.04, decay: 0.16 })),
    P('enemy_die', 'Enemy defeated', 'Enemy goes poof', (r) => ({
      wave: 'noise', freq: R(r, 450, 650), slide: -1.2, lp: 5000, lpSweep: -2, rateDiv: 2, punch: 0.4,
      sustain: 0.08, decay: R(r, 0.4, 0.55) })),
    P('player_hurt', 'Player hurt', 'Citlali gets hit', (r) => ({
      wave: 'saw', freq: R(r, 330, 400), slide: -1.5, arp: [0, -3], arpTime: 0.08, vibDepth: 1.5, vibRate: 22,
      crush: 8, sustain: 0.1, decay: 0.28 })),
    P('low_health', 'Low health beep', 'Warning beep, repeat while hearts are low', (r) => ({
      wave: 'square', duty: 0.5, freq: R(r, 880, 1000), sustain: 0.05, decay: 0.05, arp: [0, -5], arpTime: 0.06 })),
    P('explosion', 'Explosion', 'Cuete blows a cracked wall', (r) => ({
      wave: 'noise', freq: R(r, 110, 170), slide: -1, lp: 1700, rateDiv: 2, punch: 0.7,
      attack: 0.002, sustain: 0.1, decay: R(r, 0.6, 0.85) })),
    P('roll', 'Roll', 'Quick tumble on B', (r) => ({
      wave: 'noise', freq: R(r, 2500, 3500), lp: 280, lpSweep: 5, attack: 0.02, sustain: 0.0, decay: R(r, 0.11, 0.15) })),
  ] },
  { name: 'Items & rewards', items: [
    P('coin', 'Coin / pickup', 'Grab a small thing', (r) => ({
      wave: 'square', duty: 0.5, freq: R(r, 900, 1100), arp: [0, pick(r, [7, 12])], arpTime: 0.06, sustain: 0.04, decay: 0.2 })),
    P('heart', 'Heart pickup', 'Heal up', (r) => ({
      wave: 'square', duty: 0.25, freq: R(r, 500, 600), arp: [0, 4, 7, 12], arpTime: 0.05, sustain: 0.1, decay: 0.22 })),
    P('key', 'Key / small item', 'Bright two-note chime', (r) => ({
      wave: 'square', duty: 0.125, freq: R(r, 1150, 1300), arp: [0, 7], arpTime: 0.05, sustain: 0.06, decay: 0.3 })),
    P('chest', 'Chest open', 'Rising sparkle', (r) => ({
      wave: 'triangle', freq: R(r, 330, 400), arp: [0, 7, 12, 19, 24], arpTime: 0.07, vibDepth: 0.3, vibRate: 12, sustain: 0.15, decay: 0.4 })),
    P('item_get', 'Item get (short)', 'You got a new item!', (r) => ({
      wave: 'square', duty: 0.25, freq: R(r, 440, 520), arp: [0, 4, 7, 12, 16, 19, 24], arpTime: 0.07, vibDepth: 0.2, vibRate: 7,
      sustain: 0.35, decay: 0.45 })),
    P('secret', 'Secret found', 'Mysterious run of notes', (r) => ({
      wave: 'square', duty: 0.5, freq: R(r, 520, 620), arp: [0, 3, 7, 10, 12, 15, 19, 24], arpTime: 0.075, sustain: 0.3, decay: 0.3 })),
    P('powerup', 'Power-up', 'Stronger now', (r) => ({
      wave: 'square', duty: 0.5, freq: R(r, 300, 400), slide: 1.6, repeatRate: 11, sustain: 0.25, decay: 0.25 })),
  ] },
  { name: 'World', items: [
    P('door', 'Door / room change', 'Whoosh + thump as you walk through', (r) => ({
      wave: 'saw', freq: R(r, 80, 110), noiseMix: 0.6, lp: 900, lpSweep: -3, attack: 0.04, sustain: 0.1, decay: 0.32 })),
    P('step', 'Footstep', 'Soft tick. Reroll so steps do not repeat.', (r) => ({
      wave: 'noise', freq: R(r, 1200, 1900), lp: R(r, 900, 1500), attack: 0.001, sustain: 0.0, decay: R(r, 0.035, 0.055), punch: 0.5 })),
    P('push', 'Push block', 'Stone scraping along', (r) => ({
      wave: 'noise', freq: R(r, 100, 140), noiseMix: 1, lp: 900, rateDiv: 2, vibDepth: 3, vibRate: 18, attack: 0.03, sustain: 0.28, decay: 0.12 })),
    P('switch', 'Switch / click', 'Floor switch or lever', (r) => ({
      wave: 'square', duty: 0.5, freq: R(r, 1700, 2000), arp: [0, -12], arpTime: 0.02, sustain: 0.02, decay: 0.05 })),
    P('splash', 'Splash', 'Water', (r) => ({
      wave: 'noise', freq: R(r, 4500, 6000), lp: 2600, lpSweep: -4, hp: 400, attack: 0.005, sustain: 0.02, decay: 0.34 })),
  ] },
  { name: 'Flashlight & crank', items: [
    P('flash_on', 'Flashlight on', 'Click then hum up', (r) => ({
      wave: 'square', duty: 0.25, freq: R(r, 280, 340), slide: 4, sustain: 0.02, decay: 0.09 })),
    P('flash_off', 'Flashlight off', 'Power down', (r) => ({
      wave: 'square', duty: 0.25, freq: R(r, 700, 800), slide: -5, sustain: 0.02, decay: 0.1 })),
    P('crank_tick', 'Crank tick', 'Play once per crank notch while charging', (r) => ({
      wave: 'square', duty: 0.5, freq: R(r, 2000, 2400), attack: 0.001, sustain: 0, decay: 0.012 })),
    P('charge', 'Charging', 'Power building up', (r) => ({
      wave: 'triangle', freq: R(r, 180, 220), slide: 2, vibDepth: 0.5, vibRate: 10, sustain: 0.3, decay: 0.1 })),
    P('charged', 'Fully charged', 'Battery is full', (r) => ({
      wave: 'triangle', freq: R(r, 520, 620), arp: [0, 7, 12], arpTime: 0.07, sustain: 0.1, decay: 0.25 })),
  ] },
];

export const SFX_ALL = SFX_GROUPS.flatMap((g) => g.items);
export const sfxKind = (id) => SFX_ALL.find((k) => k.id === id);
export function makeSfx(id, seed = 1) {
  const kind = sfxKind(id);
  if (!kind) throw new Error('Unknown sound kind: ' + id);
  return kind.make(rng(seed * 7919 + 13));
}
