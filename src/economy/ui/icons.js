// Engraved icon set. One hand: 24x24, 1.5 stroke, round joints, thin hatching (class "e") on the shaded side.
const P = {
  // --- structures
  archer: '<path d="M8 3c6.6 1.7 10 5.2 10 9s-3.4 7.3-10 9"/><path d="M8 3 5 12l3 9" stroke-width="1"/><path d="M2.5 12h18M17.5 9.6 20.8 12l-3.3 2.4"/><path class="e" d="M2.5 12 1.2 10.4M4 12l-1.3-1.6M2.5 12l-1.3 1.6M4 12l-1.3 1.6M14.8 6.8l-1.5 1M16.5 9.2l-1.6.5M14.8 17.2l-1.5-1"/>',
  cannon: '<path d="M3.3 12.6 15.3 5.2l3.2 5.2-12 7.4c-1.5.8-3 .4-3.9-1s-.7-3.3.7-4.2z"/><path d="M14.3 4.3l4.7 7.7"/><path d="M8.5 9.6l3 5"/><circle cx="9.5" cy="17" r="4"/><circle cx="9.5" cy="17" r=".9"/><path class="e" d="M9.5 13v3M9.5 18v3M5.5 17h3M10.5 17h3M13.5 11.6l3-1.9M12.8 10.2l3-1.9"/><path d="M2 21.5h15"/>',
  mage: '<path d="M5.5 21.5 13 9.5"/><path d="M14 2.5l5 2 .8 5.3-4 3.5-4.6-2.1-.9-5.2z"/><path class="e" d="M14 2.5l.7 5.6 5.1 1.7M14.7 8.1l1.1 5.2M14.7 8.1l-4.4-2.1M7.2 21.3l5.6-8.9"/><path d="M4 4.5v3M2.5 6h3M20.5 16v3M19 17.5h3" stroke-width="1.1"/>',
  ballista: '<path d="M12 21.5V3.2"/><path d="M12 2l1.7 3.4h-3.4z"/><path d="M2.4 11.6C4.6 7.7 8 6.2 12 6.2s7.4 1.5 9.6 5.4"/><path d="M2.4 11.6 12 16.4l9.6-4.8" stroke-width="1"/><path d="M9.6 20.2h4.8M10.2 17.6h3.6"/><path class="e" d="M4.6 9.8 6 11.1M7 8.2l1 1.7M19.4 9.8 18 11.1M17 8.2l-1 1.7M10.6 8.6v5M13.4 8.6v5"/>',
  beacon: '<path d="M7 21.5V11h10v10.5M5 21.5h14"/><path d="M6 11h12l-1.2-2H7.2z"/><path d="M12 9c-2-1.2-2.4-2.9-.9-4.6.2 1 .7 1.3 1.1 1.4C12 4.200 12.300 3 13.300 2.200c-.1 1.700 1.700 2.600 1.300 4.700-.2 1.100-1.200 1.800-2.600 2.100z"/><path d="M10.300 21.500v-5c0-1.300.7-2.200 1.700-2.700 1 .5 1.700 1.400 1.700 2.700v5"/><path class="e" d="M4.500 5.500 6.300 6.300M19.500 5.500l-1.800.8M4 2.800l2.400 1.700M20 2.800l-2.400 1.700M15.300 13v7M8.500 13v7"/>',
  spikes: '<path d="M3.2 20 7.6 6.4 9.2 2.8l.5 4-4 13.7z"/><path d="M9.7 20.6 12.9 6.6l1.5-3.8.6 4-2.9 14z"/><path d="M16 20.9 18.4 8.1 19.7 4.5l.7 3.7-2.1 12.9z"/><path d="M2 14.8c6.5 1.8 13 2 20 1M2.3 17c6.3 1.7 12.6 1.9 19.3 1"/><path class="e" d="M8 8.5 6 15M13.7 8.5l-1.3 6.7M19.3 9.5l-1 6.2"/>',
  repair: '<path d="M4 8.3 10.2 3l3 3.5L7 11.8z"/><path d="M10.2 9.1 20 20.6"/><path d="M8.7 10.4 18.5 21.9" stroke-width="1"/><path class="e" d="M6 6.7l3 3.5M7.5 5.4l3 3.5"/><path d="M2.5 21v-5h7v5zM2.5 18.5h4M6.5 16v2.5" stroke-width="1.2"/>',
  // --- spells
  lightning: '<path d="M14 2 6 13h5.2L9.5 22 18.5 10h-5.3z"/><path class="e" d="M11.8 7.3 9 11.2M14.5 12l-3.3 4.5"/>',
  frost: '<path d="M12 2.5v19M3.8 7.250l16.4 9.5M20.2 7.250 3.8 16.750"/><path d="M9.7 4.5 12 6.7l2.3-2.2M9.7 19.5 12 17.3l2.3 2.2M4 10.7l3-.9-.8-3M20 13.3l-3 .9.8 3M20 10.7l-3-.9.8-3M4 13.3l3 .9-.8 3" stroke-width="1.1"/>',
  meteor: '<circle cx="8.5" cy="15.5" r="5.5"/><path d="M12.3 11 21 2.5M13.9 14 22 8.2M9.3 9.5 14.5 3"/><path class="e" d="M5.5 14l2.2 1 .6 2.4M10.5 12.5l-1.2 1.9M9.5 18.8l1-1.3 2 .2"/>',
  oil: '<path d="M3.5 8.5h13.5l-1.2 7.2a4 4 0 0 1-3.9 3.3H8.6a4 4 0 0 1-3.9-3.3z"/><path d="M5 8.5C5 3 15.5 3 15.5 8.5M2.5 8.5H18"/><path d="M20.3 12.2c0 1.8-1.5 2.6-1.5 4.3a1.6 1.6 0 0 0 3.2 0c0-1.7-1.7-2.5-1.7-4.3z"/><path class="e" d="M13.8 10.5l-.8 5M11.8 10.5l-.4 6M7 21.5c1-1.5 0-1.5 0-1.5M12 21.5c1-1.5 0-1.5 0-1.5"/>',
  // --- realm
  gold: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6.6" stroke-width="1"/><path d="M12 8v8M8 12h8M10.7 7.7h2.6M10.7 16.3h2.6M7.7 10.7v2.6M16.3 10.7v2.6"/>',
  keep: '<path d="M5 21.5V9H3.5V4h2.7v2h2.3V4h2.3v2h2.4V4h2.3v2h2.3V4h2.7v5H19v12.5z"/><path d="M9.7 21.5V17a2.3 2.3 0 0 1 4.6 0v4.5M12 10.5V13"/><path class="e" d="M15.5 11.5H19M16.5 14H19M16.5 16.5H19M16.5 19H19"/>',
  gate: '<path d="M3.5 21.5V11a8.5 8.5 0 0 1 17 0v10.5"/><path d="M6.5 21.5V11.3a5.5 5.5 0 0 1 11 0v10.2"/><path d="M9.3 6.8v14.7M12 6v15.5M14.7 6.8v14.7M6.5 11.5h11M6.5 16h11" stroke-width="1"/>',
  wall: '<path d="M2.5 20.5v-12h4V11h3.7V8.5h3.6V11h3.7V8.5h4v12z"/><path class="e" d="M2.5 14h19M2.5 17.3h19M7 11v3M13 11v3M18.5 11v3M4.5 14v3.3M10 14v3.3M16 14v3.3M7 17.3v3.2M13 17.3v3.2M19 17.3v3.2"/>',
  // --- foes
  infantry: '<path d="M4 5.5c2.7 1.3 5.3 1.3 8 0 .9 7-.6 11.8-4 14.5-3.4-2.7-4.9-7.5-4-14.5z"/><path d="M8 6.5V20M4.1 10.5h7.8" stroke-width="1"/><path d="M20.5 2.5 14.8 13.3M13 12l4 2.2M14.3 14.2l-1.7 3.3"/><path class="e" d="M9.5 13h1.8M9.5 15h1.2"/>',
  foearcher: '<path d="M8 3c6.6 1.7 10 5.2 10 9s-3.4 7.3-10 9"/><path d="M8 3v18" stroke-width="1"/><path d="M4 12h16.5M17.5 9.6 20.8 12l-3.3 2.4M4 12l-1.5-1.8M4 12l-1.5 1.8"/>',
  foemage: '<path d="M12 2.5c-4.6 2-6.8 7.5-7.5 19h15c-.7-11.5-2.9-17-7.5-19z"/><path d="M8.8 12.3c0-3.3 1.3-5 3.2-5s3.2 1.7 3.2 5S14 16.5 12 16.5s-3.2-.9-3.2-4.2z"/><path d="M10.7 11.5v.8M13.3 11.5v.8" stroke-width="1.7"/><path class="e" d="M15.5 18l1 3M12.5 18.5v3M8.7 18l-.8 3"/>',
  skeleton: '<path d="M4.5 10.5C4.5 5.7 7.7 3 12 3s7.5 2.7 7.5 7.5c0 2.5-1 4-2.7 5V18H7.2v-2.5c-1.7-1-2.7-2.5-2.7-5z"/><path d="M9 11.5a1.7 1.7 0 1 0 0-.1zM12.7 11.5a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 0 0-3.4 0zM12 14v1.2"/><path d="M8.5 18v3M10.8 18v3M13.2 18v3M15.5 18v3" stroke-width="1.1"/>',
  brute: '<path d="M5.5 6C7.5 3 16.5 3 18.5 6v9.5L15 21.5H9l-3.5-6z"/><path d="M5.5 10h5M13.5 10h5M12 4v17" /><path d="M8.3 14v.1M10 15.5v.1M8.3 17v.1M15.7 14v.1M14 15.5v.1M15.7 17v.1" stroke-width="1.7"/><path class="e" d="M14.5 5.5 17 7M14.5 7l2.5 1.3"/>',
  ram: '<path d="M2 10.5 11 4l9 6.5"/><path d="M4 10.5h14M5 10.5v7M17 10.5v7"/><path d="M2.5 13h16l3.5 1.5-3.5 1.5h-16z"/><circle cx="7" cy="19.3" r="2.2"/><circle cx="15" cy="19.3" r="2.2"/><path class="e" d="M11 4.5V10M7.7 7v3M14.3 7v3"/>',
  catapult: '<path d="M2.5 18.5h18M5 18.5l5.5-8 5.5 8"/><path d="M8.5 15.5 18.5 5"/><path d="M16.5 3c0 3 1.5 4.5 4.5 4.5"/><circle cx="19.7" cy="3.5" r="1.3"/><circle cx="6" cy="19.8" r="1.9"/><circle cx="17" cy="19.8" r="1.9"/><path class="e" d="M8 14.2h5M9 12.5l3 0"/>',
  ogre: '<path d="M5 10C4.5 5.5 7.5 3 12 3s7.5 2.5 7 7c2 .2 2.3 2.7.3 3.6C18.5 18 16 21.5 12 21.5S5.5 18 4.7 13.6C2.7 12.7 3 10.2 5 10z"/><path d="M7.8 9.5l3 1.3M16.2 9.5l-3 1.3M9.5 11.8v.2M14.5 11.8v.2M8.3 17c2.4-1.6 5-1.6 7.4 0"/><path d="M9 16.6 8.5 13.8M15 16.6l.5-2.8" stroke-width="1.7"/><path class="e" d="M15.5 5l2 2M13.5 4.5l3 3M11 13h2"/>',
  // --- upgrade tracks and actions
  range: '<path d="M12 3.2A8.8 8.8 0 1 0 20.8 12"/><path d="M12 7.3A4.7 4.7 0 1 0 16.7 12" stroke-width="1.1"/><path d="M12 12 20.5 3.5M16.7 3.5h3.8v3.8"/>',
  rate: '<path d="M3 6h13M13.5 3.5 16.3 6l-2.8 2.5M7 12h13M17.5 9.5l2.8 2.5-2.8 2.5M3 18h13M13.5 15.5l2.8 2.5-2.8 2.5"/>',
  damage: '<path d="M6 21.5 15 6"/><path d="M12.5 3.2c3.5-1.7 7 0 8.5 3.5-1.2 2.6-1 4.6.3 7.3-4 .8-7.8-1.3-9.6-4.5"/><path class="e" d="M18.5 6.5l-1 5M16.3 5.7l-1.5 4"/>',
  cooldown: '<path d="M6 2.5h12M6 21.5h12M7.5 2.5c0 5 3.5 6.5 3.5 9.5s-3.5 4.5-3.5 9.5M16.5 2.5c0 5-3.5 6.5-3.5 9.5s3.5 4.5 3.5 9.5"/><path class="e" d="M9.5 6.5h5M9 19.5l3-3 3 3M12 13v2"/>',
  power: '<path d="M12 2.5l2 6.2 6.2-1.9-4.1 5.2 4.1 5.2L14 15.3l-2 6.2-2-6.2-6.2 1.9L7.9 12 3.8 6.8 10 8.7z"/><circle cx="12" cy="12" r="1.6"/>',
  speed: '<path d="M3 13.5 12.5 4l5.5 5.5L8.5 19c-2 .7-5 1.3-5.5 1s.3-4.5 0-6.5z"/><path d="M15.3 6.7l3.5-3.5 2 2-3.5 3.5"/><path class="e" d="M6 14.5l8-8M8 16.5l8-8"/>',
  sell: '<path d="M12 3v18M7 21h10M4 6.5 12 5l8 1.5"/><path d="M1.5 14 4 6.5 6.5 14a2.6 2.6 0 0 1-5 0zM17.5 14 20 6.5l2.5 7.5a2.6 2.6 0 0 1-5 0z"/>',
  castle: '<path d="M2.5 21.5V10h2V8h1.8v2h1.5V8h1.8v3.5h4.8V8h1.8v2h1.5V8h1.8v2h2v11.5z"/><path d="M10 21.5V18a2 2 0 0 1 4 0v3.5M12 11.5V3M12 3.2l4.5 1.5L12 6.3"/><path class="e" d="M16.5 13h5M17.5 15.5h4M17.5 18h4"/>',
  shield: '<path d="M4 4c5.3 1.8 10.7 1.8 16 0 .8 9-2 14.5-8 17.5C6 18.5 3.2 13 4 4z"/><path d="M12 5.5v15M4.2 10.5h15.6" stroke-width="1.1"/>',
  // --- controls
  pause: '<path d="M7.5 4.5v15M16.5 4.5v15" stroke-width="3"/>', play: '<path d="M7 4.5 18.5 12 7 19.5z"/>',
  menu: '<path d="M4 5.5C6.5 4 9.5 4 12 5.8 14.5 4 17.5 4 20 5.5v14c-2.5-1.5-5.5-1.5-8 .3-2.5-1.8-5.5-1.8-8-.3zM12 5.8v14"/><path class="e" d="M6.3 8.5c1.2-.4 2.4-.4 3.5 0M6.3 11.5c1.2-.4 2.4-.4 3.5 0M14.3 8.5c1.2-.4 2.4-.4 3.5 0M14.3 11.5c1.2-.4 2.4-.4 3.5 0"/>',
  lanes: '<path d="M4 21.5c0-5 7-4 7-9s-5-3.5-5-8" stroke-dasharray="2.6 2.4"/><path d="M15 21.5V4M15 4.5l6.5 2.5L15 10.5"/>',
  horn: '<path d="M3 5.5C3 14 9 20 16.5 20c3 0 5-2 5-5-3.5 1.5-10.5 0-12.7-10.3z"/><path d="M2.2 5.8l7.3-1.3M6.5 12.8l5-2.3M11.3 18l3.2-4"/><path class="e" d="M16.5 17.8c1.5 0 2.7-.4 3.5-1.3M8.6 14.7l3-2"/>',
  sun: '<circle cx="12" cy="12" r="4.3"/><path d="M12 2v3.3M12 18.7V22M2 12h3.3M18.7 12H22M4.9 4.9l2.4 2.4M16.7 16.7l2.4 2.4M19.1 4.9l-2.4 2.4M7.3 16.7l-2.4 2.4"/>',
  moon: '<path d="M19.5 15.2A8.5 8.5 0 1 1 10 3.7a7 7 0 0 0 9.5 11.5z"/><path class="e" d="M6 13.5c.7 2 2 3.5 4 4.3M5.8 10.5v.7"/>',
  skull: '<path d="M4.5 10.5C4.5 5.7 7.7 3 12 3s7.5 2.7 7.5 7.5c0 2.5-1 4-2.7 5V20H7.2v-4.5c-1.7-1-2.7-2.5-2.7-5z"/><path d="M9 11.3v.4M15 11.3v.4" stroke-width="3"/><path d="M12 14v1.2M10.3 20v-2M13.7 20v-2"/>',
  close: '<path d="M5.5 5c4 5 8.5 9.5 13 14M18.5 5.3C14.5 9.5 9.5 14 5.3 18.7"/>',
  auto: '<path d="M19.5 9.5A8 8 0 0 0 5 8.5M4.5 14.5A8 8 0 0 0 19 15.5"/><path d="M5.5 4v4.7H10M18.5 20v-4.7H14"/>',
  check: '<path d="M4 13c2 1.5 3.5 3.5 4.7 6C11 12.5 15 7.5 20.5 4"/>', sound: '<path d="M3 9.5v5h4l5.5 4.5V5L7 9.5zM16 9c1.5 1.7 1.5 4.3 0 6M18.7 6.3c3 3.3 3 8.1 0 11.4"/>',
  mute: '<path d="M3 9.5v5h4l5.5 4.5V5L7 9.5zM16.5 9.5l5 5M21.5 9.5l-5 5"/>', left: '<path d="M14.5 4.5 7 12l7.5 7.5"/>', turn: '<path d="M5 13a7.3 7.3 0 1 0 2.5-5.7M7.8 3v4.5h4.5"/>',
};
P.archer_foe = P.foearcher;
const FOE = { infantry: 'infantry', archer: 'foearcher', mage: 'foemage', skeleton: 'skeleton', brute: 'brute', ram: 'ram', catapult: 'catapult', ogre: 'ogre' };
// other systems add their own drawings: 24x24 viewBox, 1.5 stroke, fine hatching in <path class="e">
export const addIcon = (name, svg) => { P[name] = svg; };
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[n] || P.shield}</svg>`;
export const foeIcon = (type, cls = '') => icon(FOE[type] || (P[type] ? type : 'infantry'), cls);

// shared paint servers: must live in an element that is never display:none
export const DEFS = '<svg class="defs" width="0" height="0" aria-hidden="true"><defs><radialGradient id="wx" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#c8463a"/><stop offset=".45" stop-color="#96281f"/><stop offset="1" stop-color="#5a120e"/></radialGradient></defs></svg>';
// wax seal: an uneven blob, a pressed rim and a device in relief
export const seal = (device, cls = '') => `<svg class="seal ${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
<path fill="url(#wx)" d="M50 3c9-1 13 5 21 7s16 4 20 12 1 14 4 22 4 15-1 23-10 9-15 16-8 13-17 14-12-3-20-2-16 3-23-2-8-13-13-19S-1 62 2 52s4-13 5-21 5-16 13-20S41 4 50 3z"/>
<path fill="none" stroke="#e2776a" stroke-opacity=".5" stroke-width="1.6" d="M22 17C32 8 45 7 52 7c8 0 12 5 19 7"/>
<circle cx="49" cy="50" r="33.5" fill="#7c1c16" stroke="#4a0d0a" stroke-width="2.2"/><path d="M17.5 60a33 33 0 0 0 57 12" fill="none" stroke="#d9685a" stroke-opacity=".55" stroke-width="1.6"/>
<g transform="translate(25.6 26.6) scale(1.950)" fill="none" stroke="#3f0a08" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${P[device]}</g>
<g transform="translate(24.8 25.6) scale(1.950)" fill="none" stroke="#e79b8a" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${P[device]}</g></svg>`;

// rule with a lozenge, used under headings
export const RULE = '<svg class="rule" viewBox="0 0 240 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5.2C40 4 75 5.8 108 5M132 5c34-.7 70 1 108-.2" fill="none" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke"/></svg><i class="loz" aria-hidden="true"></i>';
