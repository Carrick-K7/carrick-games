// Original Fortune lobby miniatures. Local coordinates are in illustration units,
// so the three compositions use the same viewBox at every card size.
type Mode = 'case' | 'scratch' | 'dice';

function series(count: number, draw: (i: number) => string): string {
  return Array.from({ length: count }, (_, i) => draw(i)).join('');
}

function ramp(id: string, colors: string, direction = 'x1="0" y1="0" x2=".9" y2="1"'): string {
  const tag = direction.startsWith('cx') ? 'radialGradient' : 'linearGradient';
  const stops = colors.split(' ');
  return `<${tag} id="${id}" ${direction}>${stops.map((stop, i) => {
    const [color, alpha = '1'] = stop.split('/');
    return `<stop offset="${i / (stops.length - 1)}" stop-color="#${color}" stop-opacity="${alpha}"/>`;
  }).join('')}</${tag}>`;
}

const horizontal = 'x2="1" y2="0"';
const vertical = 'x2="0" y2="1"';
const radial = 'cx=".5" cy=".5" r=".5"';
const metal = [
  ramp('brass', '7d3913 fce28e fffbd4 eaa23e a65b1b e8a44d fff7af c9812e 75340d', horizontal),
  ramp('rim', 'fffddb ffc656 e69b32 82400e 562007 d98e34 fff3b1', vertical),
  ramp('gold', 'ffffda ffe891 ffd154 b0641c f2a43a ffef9e'),
  ramp('shade', 'ac6f30 552007 8e501c 391704', horizontal),
  ramp('gleam', 'ffffff/0 fff5c7/.76 ffeb89/0'),
  ramp('shadow', '000308/.82 000308/.58 000308/.21 000308/0', radial),
  ramp('glow', 'fffed3 ffeed1/.89 ffb91c/.37 e18200/.11 dd8000/0', radial),
  ramp('bloom', 'ffb546/.53 fab337/.36 ffa521/.14 ffbb43/.05 ffaf30/0', radial),
].join('');

function flare(x: number, y: number, radius: number): string {
  return `<g transform="translate(${x} ${y}) scale(${radius / 10})">
    <circle r="16" fill="url(#glow)" opacity=".77"/>
    <path d="M-14 0Q-1-.7 0-11Q1-.7 14 0Q1 .7 0 11Q-1 .7-14 0Z" fill="#fffff6"/>
    <path d="M-6-6 6 6M6-6-6 6" stroke="#fffdd6" stroke-width=".55"/>
  </g>`;
}

function atmosphere(phase: number): string {
  // Fixed, irregular distribution, independent of game randomness.
  const motes = series(54, i => {
    const angle = phase + i * 2.39996;
    const distance = .63 + .37 * Math.abs(Math.sin(i * 19.39));
    const x = Math.round(220 + Math.cos(angle) * distance * 208);
    const y = Math.round(156 + Math.sin(angle) * distance * 144);
    if (i % 10 === 0) return flare(x, y, 4 + i % 3);
    return `<circle cx="${x}" cy="${y}" r="${.55 + (i % 5) * .28}" opacity="${.24 + (i % 4) * .21}"/>`;
  });
  return `<ellipse cx="220" cy="162" rx="220" ry="157" fill="url(#bloom)" opacity=".68"/>
    <ellipse cx="221" cy="286" rx="181" ry="28" fill="url(#shadow)"/>
    <g fill="#ffda82">${motes}</g>`;
}

function coin(x: number, y: number, scale: number, rotation: number, tilt = 1): string {
  return `<g transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})">
    <g transform="scale(${tilt} 1)">
      <circle cx="6" cy="3" r="46" fill="url(#rim)" stroke="#7b421c" stroke-width="2"/>
      <circle cx="5" cy="3" r="45" fill="none" stroke="#fdce65" stroke-width="3" stroke-dasharray="1.75 3"/>
      <circle r="46" fill="url(#gold)" stroke="#ffdc74" stroke-width="1.8"/>
      <circle r="42.5" fill="none" stroke="#93480d" stroke-width="5" stroke-dasharray="1 2.7"/>
      <circle r="37.5" fill="url(#rim)" stroke="#fff5ac" stroke-width="2"/>
      <circle r="34" fill="url(#gold)" stroke="#834415" stroke-width="1.3"/>
      <circle r="30.5" fill="none" stroke="#fff6b3" stroke-width="2" stroke-dasharray=".2 4.6" stroke-linecap="round"/>
      <path d="M0-27 22 1 0 28-22 1Z" fill="#8c480a" stroke="#ffdf73" stroke-width="1.6"/>
      <path d="M0-26 0 0-21 0ZM0 0 21 0 0 26Z" fill="url(#brass)"/>
      <path d="M0-18Q3-3 15 0Q3 3 0 18Q-3 3-15 0Q-3-3 0-18Z" fill="#fff4ac" stroke="#bd7214"/>
      <path d="M-43-12A45 45 0 0 1 32-31" stroke="#fffedd" stroke-width="2.6" fill="none"/>
      <path d="M-45-5A45 45 0 0 1-9-44H15L-42 11Z" fill="#fffad5" opacity=".2"/>
    </g>
  </g>`;
}

function stack(x: number, y: number, n: number, width: number): string {
  return `<g transform="translate(${x} ${y}) scale(${width / 50})">
    <ellipse rx="31" ry="11" fill="url(#shadow)"/>
    ${series(n, i => `<g transform="translate(${i % 2 ? 1 : -1} ${-i * 6})">
      <path d="M-25-7V0A25 7 0 0 0 25 0V-7Z" fill="url(#brass)" stroke="#a65c15"/>
      <path d="M-25-5A25 7 0 0 0 25-5" fill="none" stroke="#652b06" stroke-width="3.5" stroke-dasharray=".8 2.1" opacity=".65"/>
      <ellipse cy="-6" rx="25" ry="7" fill="url(#gold)" stroke="#ffd565"/>
    </g>`)}
    <ellipse cy="${-n * 6}" rx="19" ry="5" fill="none" stroke="#9e5719" stroke-width="1.4"/>
    <ellipse cy="${-n * 6}" rx="15" ry="4" fill="none" stroke="#fff8d0"/>
  </g>`;
}

function gem(x: number, y: number, size: number, angle: number): string {
  return `<g transform="translate(${x} ${y}) scale(${size}) rotate(${angle})" stroke-linejoin="round" stroke-width=".75" stroke="#e8ffff">
    <path d="M-49-9-27-31H27L49-9 0 33Z" fill="#eaffff"/>
    <path d="M-49-9-27-31-35-9Z" fill="#83defe"/>
    <path d="M-27-31-35-9-18-17Z" fill="#b9e7ff"/>
    <path d="M-27-31H0L-18-17Z" fill="#56a0c2"/>
    <path d="M-18-17 0-31 18-17 0-10Z" fill="#87f9e8"/>
    <path d="M0-31H27L18-17Z" fill="#afbeff"/>
    <path d="M27-31 35-9 18-17Z" fill="#8ad2ff"/>
    <path d="M27-31 49-9H35Z" fill="#e2ffff"/>
    <path d="M-35-9-18-17-15-7ZM0-10 18-17 15-7Z" fill="#417aad"/>
    <path d="M-15-7 0-10 15-7 0 2Z" fill="white"/>
    <path d="M-49-9H-35L0 33Z" fill="#63acdf"/>
    <path d="M-35-9-15-7 0 33Z" fill="#a6edff"/>
    <path d="M-35-9-13 9 0 33Z" fill="#4876b0"/>
    <path d="M-15-7 0 2 0 33Z" fill="#68c5ef"/>
    <path d="M0 2 15-7 0 33Z" fill="#a6f8ff"/>
    <path d="M15-7 35-9 0 33Z" fill="#345997"/>
    <path d="M15-7 13 9 0 33Z" fill="#558ec6"/>
    <path d="M35-9H49L0 33Z" fill="#a1dcff"/>
    <path d="M13 9 35-9 49-9Z" fill="#eeffff"/>
    <g stroke="none">
      <path d="M-48-9-27-31-34-16ZM-25-30-17-18-9-25ZM1-30 19-17 10-17ZM-15-7-12 7-8 4Z" fill="#ffffff"/>
      <path d="M1-30 17-18 13-26ZM-25-29-18-18-14-24ZM-34-8-12 9-19-5ZM13-7 0 3 8 8Z" fill="#55ddff"/>
      <path d="M-27-30-17-16-22-9ZM0 31 8 8 1 15ZM24-2 34-8 27-6ZM-29-5-17 0-13 9Z" fill="#f9fcff"/>
      <path d="M8 7 14-5 9 17ZM-8-2-1 2-3 13ZM16-6 33-8 19 0Z" fill="#96a7f9"/>
      <path d="M-27-31H26L31-24 18-17 0-30-9-25Z" fill="url(#gleam)"/>
    </g>
  </g>`;
}

function ingot(x: number, y: number, rot: number): string {
  return `<g transform="translate(${x} ${y}) rotate(${rot})" stroke-linejoin="round" stroke-width="1.8">
    <path d="M-38 5-30-17 47-19 54 3Z" stroke="#66310b" fill="url(#brass)"/>
    <path d="M-38 5-60-4-51-24-30-17Z" stroke="#9f5719" fill="url(#rim)"/>
    <path d="M-30-17-51-24 25-26 47-19Z" stroke="#fff7a3" fill="#ffdf67"/>
    <path d="M-29-16 45-18M-35 3 51 1" stroke="#ffec86"/>
    <path d="M-2-7 3-12 8-7 3-2ZM11-10H29M11-6H22" stroke="#955018" fill="none"/>
  </g>`;
}

const enamel = [
  ramp('malachite', '24785c 074637 01312b 001c19 054937'),
  ramp('velvet', '190f09 140604 29160c 77451a', vertical),
  ramp('sunbeam', 'ffeb97/0 ffc142/.21 ffee93/.84', vertical),
].join('');

function caseLid(): string {
  return `<path d="M95 25 108 14 347 45 334 56Z" fill="url(#gold)" stroke="#ffc155" stroke-width="2"/>
    <path d="M106 21 112 17 341 46 335 52Z" fill="#265243" stroke="#fff6ad"/>
    <path d="M334 55 347 45 395 144 383 155Z" fill="url(#shade)" stroke="#f4b349" stroke-width="2"/>
    <path d="M343 59 347 54 390 142 385 144Z" fill="#143832"/>
    <g transform="matrix(1 .128 .47 .96 95 25)">
      <rect width="239" height="104" rx="6" fill="url(#brass)" stroke="#78380d" stroke-width="2"/>
      <rect x="6" y="6" width="227" height="92" rx="5" fill="url(#shade)" stroke="#ffe08d" stroke-width="2"/>
      <rect x="14" y="14" width="211" height="79" rx="7" fill="url(#velvet)" stroke="#e5962c" stroke-width="2.5"/>
      <path d="M27 22H212Q211 30 219 31V77Q211 77 211 87H27Q27 77 20 77V31Q27 30 27 22Z" fill="none" stroke="#db9b4b" stroke-width="1.3"/>
      <path d="M27 31H212M29 36H210M34 41H205" stroke="#c28742" stroke-width="1" opacity=".4"/>
      <rect x="100" y="-6" width="39" height="21" rx="3" fill="url(#rim)" stroke="#7c3c16"/>
      <rect x="106" y="-3" width="27" height="12" rx="2" fill="#38251b" stroke="#ffe58e"/>
      <path d="M119 28 146 49 119 70 92 49Z" fill="#46270e" stroke="url(#gold)" stroke-width="2"/>
      <path d="M119 33Q121 47 135 49Q121 51 119 65Q117 51 103 49Q117 47 119 33Z" fill="#d99f46"/>
    </g>
    <path d="M96 26 334 56" stroke="#fff4a7" stroke-width="2.5"/>`;
}

function caseFront(): string {
  return `<g transform="matrix(1 .128 .04 .98 44 172)">
    <rect width="239" height="86" rx="4" fill="url(#malachite)" stroke="#854319" stroke-width="3"/>
    <path d="M8 11H230V79H8Z" fill="none" stroke="url(#gold)" stroke-width="3"/>
    <path d="M15 20H223V71H15Z" fill="none" stroke="#bf9351" stroke-width="1.4"/>
    <path d="M63 22H94L36 69H17V59ZM107 22H115L57 69H49Z" fill="#ade8c8" opacity=".12"/>
    <path d="M1 0H238V10H1ZM1 78H238V86H1Z" fill="url(#brass)" stroke="#fff19b" stroke-width="1.5"/>
    ${[0, 1].map(side => `<g transform="${side ? 'translate(239 0) scale(-1 1)' : 'translate(0 0)'}">
      <path d="M0 0H33V12Q20 12 20 24H14V65H21Q21 75 33 75V86H0Z" fill="url(#brass)" stroke="#bd7026" stroke-width="1.5"/>
      <path d="M28 25H92L102 45 93 65H28L38 54 47 65M38 54 48 44 38 34 28 45 38 54M28 25 38 34 47 25" fill="none" stroke="#b98438" stroke-width="1.4"/>
      <path d="M58 45H86M79 42 83 45 79 48 75 45Z" fill="#cf9246" stroke="#efbc68"/>
      <circle cx="10" cy="10" r="5" fill="url(#gold)" stroke="#86501e"/>
      <circle cx="10" cy="77" r="5" fill="url(#gold)" stroke="#86501e"/>
    </g>`).join('')}
    <path d="M94 1H145V18Q155 21 155 36V52Q153 70 120 77Q87 70 85 52V36Q85 21 94 18Z" opacity=".65" fill="#001410"/>
    <path d="M99-3H140V15Q150 19 150 34V47Q150 64 119 72Q88 64 88 47V34Q88 19 99 15Z" fill="url(#brass)" stroke="#ffdf83" stroke-width="2"/>
    <rect x="103" y="-4" width="32" height="21" rx="4" fill="url(#rim)" stroke="#894511" stroke-width="2"/>
    <circle cx="119" cy="42" r="24" fill="url(#rim)" stroke="#74411a" stroke-width="2"/>
    <circle cx="119" cy="42" r="20" fill="url(#gold)" stroke="#fff0a5" stroke-width="1.5"/>
    <path d="M116 42A7 7 0 1 1 122 42L125 54H113Z" fill="#271305" stroke="#9c591b" stroke-width="1.5"/>
  </g>
  <g transform="matrix(1 -.48 .04 .98 283 202.6)">
    <rect width="100" height="86" rx="3" fill="url(#malachite)" stroke="#98521f" stroke-width="2"/>
    <rect x="14" y="15" width="72" height="57" rx="4" stroke="#c79448" stroke-width="2" fill="none"/>
    <path d="M0 0H100V10H0ZM0 76H100V86H0Z" fill="url(#gold)"/>
    <path d="M0 0H11V85H0ZM88 1H100V86H88Z" fill="url(#brass)"/>
    <path d="M25 32V48Q25 61 37 61H63Q75 61 75 48V32" fill="none" stroke="#16120c" stroke-width="12"/>
    <path d="M25 28V44Q25 57 37 57H63Q75 57 75 44V28" fill="none" stroke="url(#brass)" stroke-width="8"/>
    <circle cx="25" cy="28" r="8" fill="url(#gold)" stroke="#582b0e"/>
    <circle cx="75" cy="28" r="8" fill="url(#gold)" stroke="#582b0e"/>
  </g>`;
}

function treasure(): string {
  return `<defs>${enamel}</defs>
    ${caseLid()}
    <path d="M44 172 144 124 383 155 283 203Z" stroke="url(#gold)" stroke-width="5" fill="#361500"/>
    <path d="M44 172 144 124 154 146 64 178Z" fill="url(#shade)"/>
    <path d="M44 172 124 85" stroke="#864718" stroke-width="10"/>
    <path d="M44 172 124 85" stroke="url(#brass)" stroke-width="6"/>
    <circle cx="84" cy="128" r="6" fill="url(#gold)" stroke="#7a370f"/>
    <circle cx="84" cy="128" r="2.4" fill="#8e4e16"/>
    ${series(9, i => `<path d="M207 155 126 47H${132 + (i % 3) * 7}Z" fill="url(#sunbeam)" transform="rotate(${i * 12 - 10} 207 155)" opacity=".85"/>`)}
    <ellipse cx="217" cy="136" rx="179" ry="131" fill="url(#glow)"/>
    <g fill="#ffdb50">${series(28, i => `<circle cx="${130 + (i * 47 % 211)}" cy="${49 + i * i * 23 % 67}" r="${.65 + i % 4 * .35}"/>`)}</g>
    ${stack(145, 154, 4, 68)}
    ${ingot(290, 155, 8)}
    ${ingot(288, 133, 8)}
    ${coin(159, 118, .73, -24, .68)}
    ${coin(305, 143, .79, 29, .72)}
    ${gem(223, 131, 1.17, -12)}
    ${stack(107, 170, 3, 71)}
    ${ingot(188, 188, 4)}
    ${stack(264, 192, 4, 61)}
    ${gem(139, 166, .61, 18)}
    <ellipse cx="211" cy="165" rx="179" ry="53" fill="url(#glow)" opacity=".38"/>
    <path d="M283 203 383 155" stroke="#fff8ac" stroke-width="6" stroke-linecap="round"/>
    ${caseFront()}
    ${stack(61, 269, 4, 65)}
    ${coin(90, 254, .74, 22, .8)}
    <ellipse cx="349" cy="281" rx="58" ry="9" fill="url(#shadow)"/>
    ${gem(349, 255, .84, 13)}
    ${flare(191, 107, 17)}${flare(144, 33, 9)}${flare(284, 203, 14)}
    ${flare(156, 209, 7)}${flare(331, 225, 10)}${flare(51, 231, 9)}`;
}

const ruby = [
  ramp('card', 'b94b5b 691329 36081a 751229 4e0816'),
  ramp('wine', '9f243e 560b24 300515', vertical),
  ramp('velour', '7f1722 550914 3b0313 1b020d', radial),
  ramp('foil', '576575 b8c4cb fffffc 9caec2 718199 e3eef7 848894'),
  `<pattern id="dots" width="7" height="7" patternUnits="userSpaceOnUse">
    <path d="M0 0 7 7M0 7 7 0" stroke="#fff" stroke-width=".7" opacity=".45"/>
    <circle cx="3.5" cy="3.5" r=".9" fill="#142433" opacity=".36"/></pattern>`,
].join('');

function luckyStar(x: number): string {
  return `<g transform="translate(${x} 0)" stroke-linejoin="round">
    <circle r="39" stroke="#ac6428" stroke-width="1.5" fill="none" stroke-dasharray=".4 3.3" stroke-linecap="round"/>
    <circle r="36" fill="url(#bloom)"/>
    <path d="M0-36 11-12 36-9 18 9 22 33 0 21-22 33-18 9-36-9-11-12Z" transform="translate(0 2)" fill="#341006" stroke="#3a0e00" stroke-width="4"/>
    <path d="M0-37 11-13 36-10 18 8 22 32 0 20-22 32-18 8-36-10-11-13Z" fill="url(#gold)" stroke="#ffd05c" stroke-width="3.5"/>
    <path d="M0 2 0-37-11-13Z" fill="#ffffdc"/>
    <path d="M0 2 0-37 11-13Z" fill="#e38417"/>
    <path d="M0 2 11-13 36-10Z" fill="#ffef9b"/>
    <path d="M0 2 36-10 18 8Z" fill="#b35c07"/>
    <path d="M0 2 18 8 22 32Z" fill="#fabb34"/>
    <path d="M0 2 22 32 0 20Z" fill="#813205"/>
    <path d="M0 2 0 20-22 32Z" fill="#df8215"/>
    <path d="M0 2-22 32-18 8Z" fill="#fff3ba"/>
    <path d="M0 2-18 8-36-10Z" fill="#d47610"/>
    <path d="M0 2-36-10-11-13Z" fill="#ffe381"/>
    <path d="M-36-10-11-13 0-37M11-13 36-10M-22 32-18 8" stroke="#ffffd9" stroke-width="1.8" fill="none"/>
    <path d="M0-10 5-4 14-3 7 4 9 14 0 9-9 14-7 4-14-3-5-4Z" fill="url(#glow)"/>
  </g>`;
}

function scrollwork(): string {
  return `<g fill="none" stroke="url(#gold)" stroke-linecap="round">
    <path d="M-145-51V-68Q-125-68-125-86H-18" stroke-width="2"/>
    <path d="M-138-58C-117-53-107-80-121-75Q-128-72-121-68C-100-57-105-92-84-76S-44-79-22-73"/>
    <path d="M-138-54Q-116-48-109-66Q-103-79-97-69C-80-45-59-75-27-63" stroke-width="1.4"/>
    <path d="M-120-60Q-87-45-24-67M-119-58Q-98-51-77-62T-24-64"/>
    <path d="M-143-80-137-87-131-80-137-73Z" fill="url(#brass)"/>
    <path d="M-52-73-46-78-39-73-46-69Z" fill="#ffe09a"/>
  </g>`;
}

function foil(): string {
  const shape = `M-128-45H-71L-106-36-98-37-116-30-112-30-134-22-121-25-129-19-113-22-136-11-128-11-135-6-127-7-138-2V-36Q-138-45-128-45Z
    M138-37V37Q138 45 128 45H36L72 37 63 38 98 26 77 30 111 15 103 16 126 4 107 10 120 2 94 9 132-10 126-11 133-17 105-8 119-16 86-7 123-23 96-18 118-30 89-22 109-34 81-29 114-41 90-38 110-45H128Q138-45 138-37Z
    M-138 11-125 6-136 16-128 15-134 21-117 17-126 24-120 23-132 31-85 19-106 28-91 26-117 37-71 28-91 35-85 36-113 45H-127Q-138 45-138 35Z`;
  return `<path d="${shape}" fill="url(#foil)" stroke="#f3f7ff" stroke-width="1.3"/>
    <path d="${shape}" fill="url(#dots)"/>
    <path d="M90 16 104 10M113 22 126 14M68 38 84 32M-125 6-114 1M-96-33-78-39M57-39 76-43M96-28 108-37M99-6 111-12M51 40 68 36M-97 36-84 33" stroke="#e1e7f2" stroke-width="2" stroke-linecap="round"/>
    <path d="M77 31 90 24 83 30ZM-131-16-121-19-123-14ZM98-14 104-19 102-14ZM116 7 123 1 123 4ZM65-34 72-36 69-33ZM-78 32-88 35-86 31Z" fill="#929cb3"/>`;
}

function scratch(): string {
  const silhouette = 'M-141-99H141Q153-99 153-87V-11A11 11 0 0 0 153 11V87Q153 99 141 99H-141Q-153 99-153 87V11A11 11 0 0 0-153-11V-87Q-153-99-141-99Z';
  const scroll = scrollwork();
  return `<defs>${ruby}</defs>
    <g transform="translate(210 161) rotate(-6)">
      <path d="${silhouette}" fill="url(#wine)" stroke="#a96430" stroke-width="5"/>
      <path d="${silhouette}" fill="none" stroke="#f1c163" stroke-width="1.6"/>
      <rect x="-142" y="-90" width="284" height="180" rx="9" fill="none" stroke="#e3a348" stroke-width="2"/>
      <rect x="-134" y="-82" width="268" height="164" rx="6" fill="none" stroke="#eaad55" stroke-width="3.5" stroke-dasharray="1 5"/>
    </g>
    <g transform="translate(202 153) rotate(-17) skewX(-8)">
      <path d="${silhouette}" transform="translate(0 7)" fill="#22060b" stroke="#430e08" stroke-width="6"/>
      <path d="${silhouette}" transform="translate(0 5)" fill="url(#brass)" stroke="url(#brass)" stroke-width="6"/>
      <path d="${silhouette}" fill="url(#card)" stroke="#721f08" stroke-width="6.5"/>
      <path d="${silhouette}" fill="none" stroke="url(#gold)" stroke-width="4"/>
      <path d="${silhouette}" transform="scale(.965 .943)" fill="none" stroke="url(#gold)" stroke-width="1.2"/>
      ${scroll}<g transform="scale(-1 1)">${scroll}</g>
      <g transform="scale(1 -1)">${scroll}</g><g transform="scale(-1 -1)">${scroll}</g>
      <path d="M-21-86-12-79-10-89 0-80 10-89 12-79 21-86 15-68H-15ZM-13-64H13V-60H-13Z" fill="url(#gold)" stroke="#ffce6e" stroke-width=".9"/>
      <circle cy="-88" r="3" fill="#fff4b3"/>
      <rect x="-21" y="63" width="42" height="24" rx="2" fill="#ffeab2"/>
      <path d="M-17 75H17" stroke="#371622" stroke-width="17" stroke-dasharray="1 2 3 1 2 1 1 2"/>
      <rect x="-140" y="-47" width="280" height="94" rx="12" fill="url(#velour)" stroke="url(#brass)" stroke-width="5"/>
      <path d="M-44-41V41M44-41V41" stroke="#ffce7a" stroke-dasharray=".6 6" stroke-width="2" stroke-linecap="round" opacity=".65"/>
      ${[-87, 0, 87].map(luckyStar).join('')}
      ${foil()}
      <path d="M-140-42V-46Q-140-51-133-51H136M-132 51H124" fill="none" stroke="url(#gold)" stroke-width="1.8"/>
      <path d="M-132-90H-90L-142-40V-80ZM-78-91H-22L-131 14-137-29Z" fill="url(#gleam)" opacity=".3"/>
      ${flare(-86, -35, 10)}${flare(11, -14, 7)}${flare(-134, 69, 7)}
    </g>
    <ellipse cx="351" cy="184" rx="68" ry="43" fill="url(#shadow)" transform="rotate(-14 351 184)"/>
    <ellipse cx="313" cy="166" rx="72" ry="53" fill="url(#bloom)"/>
    ${coin(349, 153, 1.48, 26, .71)}
    <g fill="url(#foil)" stroke="#eef6ff" stroke-width="1">
      <path d="M289 165 305 159 294 169ZM318 197 328 186 325 199ZM268 199 279 191 271 201ZM361 239 371 224 369 237ZM335 228 346 221 343 226Z"/>
      <path d="M289 194 294 188 296 192ZM384 199 393 202 388 207ZM310 232 317 226 313 237Z"/>
    </g>
    ${flare(321, 105, 12)}${flare(86, 279, 12)}${flare(360, 47, 7)}
    ${flare(300, 181, 8)}`;
}


const resin = [
  ramp('ivory', 'fff5c8 f5d699 a97c48 f7da96 936236 553924'),
  ramp('top', 'ffe498 fff6d7 fffdf5 fffcf4 fff7cf f8c673'),
  ramp('front', 'ffdf9e fff8e6 fffdf5 fffbec f1cf99 c68436'),
  ramp('side', 'fff0c9 f6e0b7 d8b081 b38452 e3b471', 'x1=".3" y1=".1" x2=".8" y2="1"'),
  ramp('edge', 'fffced ffffd9 ffc572 fff9d1 c58a42 8c4e1d ffffde'),
  ramp('lip', 'fff4ba/0 ffffff/.97 fffdeb/.83 f9d9a3/.2 c48950/.51', vertical),
  ramp('recess', '743716 a56327 d4a467 fffce0 fff8da', vertical),
  ramp('onyx', '0f1b30 0a1223 00050a 1f2b3b 534638', 'cx=".42" cy=".44" r=".62"'),
  ramp('amber', 'fffabe ffc337 e0961f 9d4a0f 54280c', 'cx=".67" cy=".75" r=".85"'),
  ramp('flash', 'ffffff/.75 ffffff/.55 fffdeb/0', radial),
  ramp('trail', 'ffd284/0 ffd892/.84 f6a53e/.18 ffc259/0', horizontal),
].join('');

function pip(x: number, y: number, gilded: boolean, large: boolean): string {
  return `<g transform="translate(${x} ${y}) scale(${large ? 1.7 : 1})">
    <circle r="13.6" fill="url(#recess)"/>
    <circle cy="-.5" r="11.8" fill="${gilded ? 'url(#amber)' : 'url(#onyx)'}" stroke="${gilded ? '#ad601a' : '#442614'}" stroke-width=".8"/>
    <path d="M-10 0Q-5-15 8-7Q-2-9-10 0Z" fill="#fff8d6" opacity=".65"/>
    <path d="M-6 7Q2 12 8 5" stroke="#ffe6ac" opacity=".45" stroke-width="1.3" fill="none"/>
    <ellipse cx="-4.4" cy="-7.2" rx="3" ry="1.5" fill="#fffef6" opacity=".8" transform="rotate(-24 -4.4 -7.2)"/>
  </g>`;
}

function pips(count: number, gilded: boolean): string {
  const marked = (x: number, y: number) => pip(x, y, gilded, count === 1);
  let dots = count % 2 === 1 ? marked(60, 60) : '';
  if (count >= 2) dots += marked(29, 29) + marked(91, 91);
  if (count >= 4) dots += marked(91, 29) + marked(29, 91);
  if (count === 6) dots += marked(29, 60) + marked(91, 60);
  return dots;
}

type Point = [number, number];

function dieFace(start: Point, u: Point, v: Point, side: string, count: number): string {
  return `<g transform="matrix(${u.join(' ')} ${v.join(' ')} ${start.join(' ')})">
    <rect width="120" height="120" rx="16" fill="url(#edge)"/>
    <rect x="2" y="2" width="116" height="116" rx="15" fill="url(#${side})" stroke="url(#lip)" stroke-width="2"/>
    <path d="M8 73Q38 40 112 29V15Q112 7 101 7H18Q8 7 8 18Z" fill="white" opacity=".12"/>
    <path d="M3 76V24Q2 4 21 4H72" fill="none" stroke="white" stroke-linecap="round" stroke-width="2" opacity=".81"/>
    <path d="M8 100Q8 113 21 113H98Q114 113 114 97V57" stroke="#fff1c9" stroke-width="1.3" opacity=".49" fill="none"/>
    <path d="M116 17Q119 54 115 83Q110 55 116 17Z" fill="#fffef1" opacity=".74"/>
    ${pips(count, count === 1 || count === 4)}
    <ellipse cx="21" cy="8" rx="24" ry="8" fill="url(#flash)" opacity=".75"/>
    <ellipse cx="108" cy="104" rx="11" ry="10" fill="url(#glow)" opacity=".42"/>
  </g>`;
}

// Project all three faces from the same cube so the bevels meet as it turns.
function die(azimuth: number, elevation: number, values: [number, number, number]): string {
  const a = azimuth * Math.PI / 180, b = elevation * Math.PI / 180;
  const x: Point = [Math.cos(a), Math.sin(a) * Math.sin(b)];
  const y: Point = [Math.sin(a), -Math.cos(a) * Math.sin(b)];
  const z: Point = [0, Math.cos(b)];
  const corner = (i: number, j: number, k: number): Point => [
    60 * (i * x[0] + j * y[0]),
    60 * (i * x[1] + j * y[1] + k * z[1]),
  ];
  const left = corner(-1, -1, -1);
  const top = corner(-1, 1, -1);
  const right = corner(1, 1, -1);
  const near = corner(1, -1, -1);
  const hull = [left, top, right, corner(1, 1, 1), corner(1, -1, 1), corner(-1, -1, 1)];
  const arc = (u: Point, v: Point) => `${u[0] * .87 + v[0] * .13} ${u[1] * .87 + v[1] * .13}`;
  const outline = hull.map((c, i) =>
    `${i ? 'L' : 'M'}${arc(c, hull[(i + 5) % 6])}Q${c.join(' ')} ${arc(c, hull[(i + 1) % 6])}`).join('');
  return `<path d="${outline}Z" fill="url(#ivory)" stroke="#ffdc88" stroke-width="1.8"/>
    ${dieFace(top, x, [-y[0], -y[1]], 'top', values[0])}
    ${dieFace(near, y, z, 'side', values[2])}
    ${dieFace(left, x, z, 'front', values[1])}
    <circle cx="${near[0]}" cy="${near[1]}" r="15" fill="url(#flash)"/>`;
}

function dice(roll?: readonly [number, number]): string {
  if (roll) return `<defs>${resin}</defs>
    <g transform="translate(20 94) rotate(-10 88 88) scale(1.45)">${dieFace([0,0], [1,0], [0,1], 'top', roll[0])}</g>
    <g transform="translate(230 52) rotate(12 88 88) scale(1.45)">${dieFace([0,0], [1,0], [0,1], 'top', roll[1])}</g>`;
  return `<defs>${resin}</defs>
    <g fill="none" stroke="url(#trail)" stroke-width="2">
      <path d="M11 187Q61 60 217 24"/>
      <path d="M15 191Q60 85 174 43" opacity=".7"/>
      <path d="M187 287Q336 281 425 173"/>
      <path d="M221 293Q332 288 420 190" opacity=".59"/>
    </g>
    <ellipse cx="306" cy="254" rx="95" ry="31" fill="url(#shadow)"/>
    <g transform="translate(296 120) rotate(-23) scale(1.09)">
      ${die(49, 25, [6, 3, 2])}
    </g>
    <ellipse cx="205" cy="198" rx="79" ry="107" fill="url(#shadow)" transform="rotate(27 205 198)"/>
    <g transform="translate(148 185) rotate(17) scale(1.18)">
      ${die(36, 30, [4, 1, 5])}
    </g>
    ${flare(102, 74, 11)}${flare(356, 46, 8)}${flare(334, 212, 11)}${flare(126, 249, 8)}`;
}

// IDs must be document-unique if the lobby and a preview are mounted together.
let serial = 0;
export function lobbyArt(mode: Mode, roll?: readonly [number, number]): string {
  const [art, phase] = mode === 'case' ? [treasure(), 0] : mode === 'scratch' ? [scratch(), 1] : [dice(roll), 2];
  const prefix = `ft-lobby-${++serial}-`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 320" aria-hidden="true" focusable="false">
    <defs>${metal}</defs>${atmosphere(phase)}${art}</svg>`.replace(/(id="|url\(#)/g, `$1${prefix}`);
}
