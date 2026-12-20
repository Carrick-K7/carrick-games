// Original miniature illustrations for the wealth center. Keep the object
// silhouettes readable at half size. All other detail is decorative.
const finishes: Record<string, string> = {
  brass: 'fff1a9 f4b64b 96531f f6b747 ffe4a0',
  gold: 'fff8cf ffce61 f2a538 b36a21',
  steel: '657c8e edf8ff 98acbf dfeef8 587187',
  silver: 'fafcff c5d8e3 7b94ab b6cadb 425971',
  glass: '7297ae 345573 0e273e',
  ink: '3d526a 13273d 060f1e 223648',
  red: 'ff9863 f73c2d af181b ff4433 930f1c',
  leather: 'e49647 c26029 9d3919',
  sea: '94ede7 34b8c9 167a9c',
};

function ground(radius: number): string {
  return `<ellipse cx="100" cy="105" rx="${radius}" ry="5" fill="#0a1729" opacity=".22"/>`;
}

function glint(x: number, y: number, scale = 1): string {
  return `<path transform="translate(${x} ${y}) scale(${scale})" fill="#fffde8" stroke="#fed684" stroke-width=".55"
    d="M0-11Q1-1 8 0Q1 1 0 11Q-1 1-8 0Q-1-1 0-11"/>`;
}

function bar(x: number, y: number): string {
  return `<g transform="translate(${x} ${y})">
    <path fill="url(#brass)" d="M0 36 7 9 56 9 64 36Z"/>
    <path fill="url(#gold)" d="M7 9 29 0H76L56 9Z"/>
    <path fill="#b0601c" d="M56 9 76 0 83 25 64 36Z"/>
    <path fill="#ffba3e" d="M62 8 72 4 80 24 73 28Z"/>
    <path stroke="#fff1a8" stroke-width="1.8" d="M2 31 7 10H56L76 1" fill="none"/>
    <path d="M23 18 29 14 35 18 29 22ZM20 26H39M24 30H35" fill="none" stroke="#ffe185" stroke-width="1.4"/>
    <path d="M0 36H64L83 25" fill="none" stroke="#97551f" stroke-width="1.8"/>
  </g>`;
}

function bitcoin(): string {
  const glyph = 'M-16-19H-8V-27H-3V-19H1V-27H6V-19Q17-17 16-9Q16-3 11-1Q19 1 18 9Q17 19 6 19V27H1V19H-3V27H-8V19H-16V14L-12 13V-13L-16-14ZM-5-14V-3Q8-2 8-9T-5-14ZM-5 2V14Q10 15 10 8T-5 2Z';
  return `${ground(47)}<g transform="translate(100 58) rotate(13)">
    <circle cy="5" r="47" fill="url(#brass)" stroke="#a26020" stroke-width="2"/>
    <circle r="47" fill="url(#gold)" stroke="#ffe394" stroke-width="2"/>
    <circle r="42.5" fill="none" stroke="#bf741f" stroke-width="6" stroke-dasharray="1.4 2.4"/>
    <circle r="38" fill="#f2a122" stroke="#fff3b6" stroke-width="1.5"/>
    <circle r="35" fill="url(#gold)" stroke="#b47023" stroke-width="1.6"/>
    <path d="M-20-10H-30M-19 0H-33M-20 10H-30M21-10H30M23 0H33M21 10H30" stroke="#d68526" stroke-width="2"/>
    <path fill="#8b4313" fill-rule="evenodd" transform="translate(0 2)" d="${glyph}"/>
    <path fill="#fff6c7" fill-rule="evenodd" d="${glyph}"/>
  </g>${glint(66, 26)}`;
}

function cash(): string {
  return `${ground(81)}<g transform="translate(100 61) rotate(-11)">
    <path d="M-76-29H76V35H-76Z" fill="#87aa90" stroke="#496d69" stroke-width="2"/>
    <path fill="none" stroke="#d5e8bb" stroke-width="1.5" d="M-76 31H76M-76 27H76M-76 23H76M-76 19H76"/>
    <rect x="-77" y="-36" width="154" height="53" rx="2" fill="#d4eab9" stroke="#4c7c64" stroke-width="1.8"/>
    <rect x="-71" y="-31" width="142" height="43" rx="6" fill="#70aa84" stroke="#2c715d" stroke-width="2"/>
    <rect x="-66" y="-27" width="132" height="35" rx="6" fill="none" stroke="#cde5af"/>
    <ellipse cx="-22" cy="-10" rx="25" ry="19" fill="#367666" stroke="#dae9bc" stroke-width="2"/>
    <path d="M-15-17Q-18-21-23-20C-33-20-35-10-22-10S-10 1-22 1Q-28 1-30-3M-22-24V5" stroke="#e5f3c8" stroke-width="3.5" fill="none"/>
    <path d="M-59-14H-51M-59-8H-52M7-14H15M7-8H15M50-4 56-17 62-4Z" stroke="#cde5ac" stroke-width="2" fill="none"/>
    <path d="M20-37H45V36H20Z" fill="#aa6925"/>
    <path d="M19-37H44V18H19Z" fill="#ffdc87"/>
    <path d="M19-37V18M44-37V18" stroke="#fff8c3" stroke-width="2"/>
    <path d="M20 20H44V35H20Z" fill="#db902f"/>
  </g>`;
}

function oil(): string {
  const band = (y: number) => `<path transform="translate(100 ${y})" fill="url(#steel)" stroke="#263d52" stroke-width="1.4" d="M-39-2Q0 9 39-2V3Q0 14-39 3Z"/>`;
  return `${ground(46)}
    <path d="M63 18H137V98Q100 112 63 98Z" fill="url(#ink)" stroke="#647d8c" stroke-width="1.5"/>
    <path d="M63 36Q100 47 137 36V76Q100 87 63 76Z" fill="url(#brass)"/>
    <path d="M103 45C100 56 87 63 93 72C99 81 113 75 111 65Q110 59 103 45Z" fill="#0b2132"/>
    <path d="M96 65Q94 71 100 72" fill="none" stroke="#7596ac" stroke-width="2"/>
    <path d="M73 17V100H80V17Z" fill="#d8ecff" opacity=".2"/>
    ${[18, 36, 76, 97].map(band).join('')}
    <ellipse cx="100" cy="18" rx="39" ry="9" fill="#4e677a" stroke="url(#steel)" stroke-width="3"/>
    <ellipse cx="115" cy="17" rx="6" ry="2.6" fill="#0b2132" stroke="#b0c7d1" stroke-width="1.5"/>`;
}

function diamond(): string {
  return `${ground(40)}
    <g stroke-linejoin="round" stroke="#c5fafa" stroke-width=".9">
      <path d="M31 44 58 14H142L169 44 100 106Z" fill="#69ccdc"/>
      <path d="M31 44 58 14 75 44Z" fill="#e3fcfc"/>
      <path d="M58 14H100L75 44Z" fill="#76cedc"/>
      <path d="M58 14 74 25 75 44Z" fill="#4a96cc"/>
      <path d="M75 44 100 14 125 44Z" fill="#fffef5"/>
      <path d="M100 14H142L125 44Z" fill="#c2e9ff"/>
      <path d="M125 44 125 26 142 14Z" fill="#86a8e6"/>
      <path d="M125 44 142 14 169 44Z" fill="#effcff"/>
      <path d="M31 44H75L100 106Z" fill="#438ec8"/>
      <path d="M169 44H125L100 106Z" fill="#4179b5"/>
      <path d="M75 44H125L100 106Z" fill="#98e1eb"/>
      <path d="M75 44 100 65 125 44Z" fill="#faffff"/>
      <path d="M75 44 100 106 100 65Z" fill="#6caae0"/>
      <path d="M31 44 71 68 75 44Z" fill="#a3f9f0"/>
      <path d="M125 44 129 68 169 44Z" fill="#a7b8ff"/>
    </g>
    ${glint(55, 18, 1.3)}${glint(149, 59, .8)}`;
}

function ring(): string {
  return `${ground(48)}<g transform="translate(100 59) rotate(-22)">
    <path d="M-54-11A54 27 0 0 1 54-11V11A54 27 0 0 0-54 11Z" fill="url(#steel)" stroke="#667e9c" stroke-width="1.5"/>
    <path d="M-48-9A48 21 0 0 1 48-9V11A48 21 0 0 0-48 11Z" fill="url(#silver)"/>
    <path d="M-54-11A54 27 0 0 0 54-11V11A54 27 0 0 1-54 11Z" fill="url(#steel)" stroke="#819cb3" stroke-width="1.5"/>
    <ellipse cy="-11" rx="51" ry="24" fill="none" stroke="url(#silver)" stroke-width="6"/>
    <ellipse cy="-11" rx="54" ry="27" fill="none" stroke="#e8f8ff" stroke-width="1.5"/>
    <path d="M-53-5C-43 23 43 23 53-5M-53 6C-43 37 43 37 53 6" stroke="#5d7a98" stroke-width="1.5" fill="none"/>
    <path d="M-8 27 0 19 8 27 0 35Z" fill="#205183" stroke="#eefaff" stroke-width="2"/>
    <path d="M-6 27 0 21 6 27Z" fill="#a1e8ff"/>
    ${glint(-39, -28)}${glint(34, 11, .7)}
  </g>`;
}

function headphones(): string {
  const cup = `<g transform="translate(57 81) rotate(-18)">
    <rect x="-13" y="-25" width="37" height="51" rx="13" fill="url(#ink)" stroke="#7193a4" stroke-width="1.5"/>
    <rect x="9" y="-22" width="14" height="45" rx="7" fill="#293e51"/>
    <rect x="15" y="-17" width="6" height="34" rx="3" fill="#060f1c"/>
    <path d="M-3-29Q-22-19-21 1T-3 24L6 21V-21Z" fill="url(#silver)" stroke="#6994a8"/>
    <rect x="-20" y="-18" width="24" height="37" rx="10" fill="url(#glass)" stroke="url(#brass)" stroke-width="2"/>
    <path d="M-15-6V5M-11-11V10M-7-11V10M-3-6V5" stroke="#a7d4e3" stroke-width="1.3" stroke-linecap="round" opacity=".6"/>
  </g>`;
  return `${ground(62)}
    <path d="M43 73C24-8 176-8 157 73" fill="none" stroke="url(#steel)" stroke-width="9"/>
    <path d="M42 57C42-2 158-2 158 57" fill="none" stroke="#69839a" stroke-width="16"/>
    <path d="M42 57C42-2 158-2 158 57" fill="none" stroke="url(#ink)" stroke-width="13"/>
    <path d="M56 25Q100-5 144 25" fill="none" stroke="#a8bccc" stroke-width="1.8"/>
    <path d="M35 51H49M151 51H165" stroke="#ebbb68" stroke-width="4"/>
    ${cup}<g transform="translate(200 0) scale(-1 1)">${cup}</g>`;
}

function phone(): string {
  const camera = (x: number, y: number) => `<g transform="translate(${x} ${y})">
    <circle r="6" fill="#0e2133" stroke="url(#steel)" stroke-width="1.6"/>
    <circle r="3.4" fill="#27415b"/><circle r="2.3" fill="#080e1b"/>
    <circle cx="-1.6" cy="-1.5" r="1" fill="#97deff"/></g>`;
  return `${ground(52)}
    <g transform="translate(76 58) rotate(-12)">
      <rect x="-26" y="-48" width="51" height="95" rx="9" fill="url(#brass)" stroke="#906634" stroke-width="2"/>
      <rect x="-26" y="-48" width="49" height="94" rx="8" fill="#dec49b" stroke="#fff2c5"/>
      <rect x="-23" y="-45" width="28" height="28" rx="6" fill="#b79a72" stroke="#f8e8ba"/>
      ${camera(-16, -38)}${camera(-16, -24)}${camera(-2, -31)}
      <circle cx="-2" cy="-41" r="2.6" fill="#fff3da"/>
    </g>
    <g transform="translate(121 61) rotate(10)">
      <rect x="-26" y="-49" width="53" height="98" rx="9" fill="#050e1a" stroke="url(#brass)" stroke-width="2"/>
      <rect x="-23" y="-46" width="47" height="92" rx="7" fill="url(#glass)"/>
      <path d="M-23 16Q-6-13 24-26V-2Q-9 10-23 40Z" fill="#409fb6"/>
      <path d="M24-23Q-1-6-23 34V20Q-2-10 24-24Z" fill="#a6e9dc"/>
      <path d="M-20 45Q4 7 24 8V36Q1 30-20 45Z" fill="url(#gold)"/>
      <path d="M4 35 24 24V40L21 45H-15Z" fill="#152643"/>
      <rect x="-8" y="-44" width="17" height="4" rx="2" fill="#020814"/>
      <path d="M-7 42H8" stroke="white" stroke-width="1.5" stroke-linecap="round"/>
    </g>`;
}

function watch(): string {
  const links = Array.from({ length: 8 }, (_, i) => `<g transform="translate(0 ${i * 13 - 52})">
    <rect x="-21" width="42" height="13" rx="3" fill="url(#steel)" stroke="#324859"/>
    <rect x="-10" width="20" height="13" rx="2" fill="url(#brass)" stroke="#99682e" stroke-width=".8"/>
  </g>`);
  const indices = Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30})" stroke="#f8e5a9" stroke-width="${i % 3 ? 2 : 3.5}" d="M0-26V-21"/>`);
  return `${ground(40)}<g transform="translate(100 60) rotate(16)">
    ${links.join('')}
    <rect x="37" y="-6" width="8" height="12" rx="2" fill="url(#gold)"/>
    <circle r="40" fill="url(#silver)" stroke="#7c93a0" stroke-width="1.6"/>
    <circle r="36" fill="#0e4851" stroke="url(#brass)" stroke-width="2"/>
    <circle r="32.5" stroke="#e0ede7" stroke-width="3" stroke-dasharray="1.1 4" fill="none"/>
    <circle r="29" stroke="url(#brass)" stroke-width="1.5" fill="url(#glass)"/>
    ${indices.join('')}
    <path d="M-13-8 0 0 16-10" stroke="#fae7b1" stroke-linecap="round" stroke-width="3" fill="none"/>
    <path d="M-5 21 1-5" stroke="#ff854b" stroke-width="1.5"/>
    <path d="M15-3H24V4H15Z" fill="#f6efda"/>
    <path d="M18-1V2M21-1V2" stroke="#263943"/>
    <circle r="2.5" fill="#f5c570"/>
    <path d="M-28 5A28 28 0 0 1 15-24L-24 14Z" fill="white" opacity=".12"/>
  </g>${glint(78, 27, .8)}`;
}

function bag(): string {
  return `${ground(64)}
    <path d="M83 45C83-3 132-3 131 47" stroke="#80361d" stroke-width="8" fill="none"/>
    <path d="M48 38 152 34 164 97 145 105 35 101Z" fill="#803419" stroke="#68321f" stroke-width="2"/>
    <path d="M149 38 154 86 162 97 145 103Z" fill="#c16332"/>
    <path d="M48 38 139 40 145 105 35 101Z" fill="url(#leather)" stroke="#eb9f61" stroke-width="1.4"/>
    <path d="M50 43 135 45 140 100 41 97Z" stroke="#efb878" stroke-width="1.2" stroke-dasharray="3 3" fill="none"/>
    <path d="M48 38 140 40 137 66 48 63Z" fill="#9f441e"/>
    <path d="M49 40 139 42 137 60 48 58Z" fill="#db7b37"/>
    <path d="M45 57 141 59" stroke="#f0ac6b" stroke-width="8"/>
    <path d="M45 57 141 59" stroke="#bb5720" stroke-width="5"/>
    <path d="M68 48C69-4 116-4 117 49" stroke="#743220" stroke-width="8" fill="none"/>
    <path d="M68 46C69-4 116-4 117 48" stroke="#e58c49" stroke-width="4" fill="none"/>
    <path d="M61 42H75V49H61ZM110 44H124V51H110ZM55 52H61V62H55ZM125 54H131V64H125Z" fill="url(#gold)" stroke="#a26525"/>
    <rect x="81" y="52" width="23" height="14" rx="2" fill="url(#brass)" stroke="#793d1d"/>
    <rect x="87" y="56" width="11" height="5" rx="2" fill="#915226"/>
    <path d="M116 50 122 72 128 84 113 87 115 72Z" fill="#854221" stroke="#f2a455"/>`;
}

function wheel(x: number, luxury = false): string {
  return `<g transform="translate(${x} 81)">
    <circle r="16.5" fill="#091220" stroke="#334051" stroke-width="2"/>
    <circle r="12" fill="#203042" stroke="url(#silver)" stroke-width="2.5"/>
    <path d="M0-11V11M-11 0H11M-7.8-7.8 7.8 7.8M-7.8 7.8 7.8-7.8" stroke="${luxury ? '#eed098' : '#a1b8cb'}" stroke-width="2"/>
    <circle r="3.4" fill="url(#silver)" stroke="#132133" stroke-width="1.5"/>
  </g>`;
}

function vehicle(kind: 'car' | 'supercar' | 'luxury'): string {
  const silver = `<path d="M13 77 16 59 36 55Q64 29 98 34Q119 36 139 54Q169 57 184 69L190 82 174 86 18 86Z" fill="url(#silver)" stroke="#6d8598" stroke-width="1.5"/>
    <path d="M50 55Q70 35 98 38Q114 39 132 55Z" fill="url(#glass)" stroke="#f6fdff" stroke-width="2"/>
    <path d="M83 37 79 54H86L91 37Z" fill="#819bb1"/>
    <path d="M7 78H24Q30 58 50 57L17 62 12 72ZM64 81 124 76 129 82 67 86ZM164 60 181 70 174 70Z" fill="#f7faff"/>
    <path d="M84 58 80 78H126L130 57ZM72 61H81" fill="none" stroke="#617789"/>
    <path d="M16 60H33L26 66H15Z" fill="#ed493e"/>
    <path d="M169 63 181 66 186 73H178Z" fill="#dcfcff" stroke="#657c97"/>
    <path d="M119 52 127 51 133 58H120Z" fill="#d3e7ef"/>`;
  const red = `<path d="M10 70 15 55 49 51Q71 40 103 40L143 56 182 67 192 84 162 87H20L8 82Z" fill="url(#red)" stroke="#a22225" stroke-width="1.5"/>
    <path d="M25 56 23 46 14 46 9 42 44 43 41 47H29L34 54Z" fill="#1d2d42" stroke="#718294"/>
    <path d="M58 53Q79 43 102 43L135 56Z" fill="url(#glass)" stroke="#ffae86" stroke-width="1.5"/>
    <path d="M78 47 71 54H80L86 44Z" fill="#e24634"/>
    <path d="M15 57H51L99 59 74 77 119 62 151 61 182 69 174 69 187 76 180 72 159 66 129 70 120 81 66 84Z" fill="#de281d"/>
    <path d="M56 59 99 60 72 74ZM115 81 139 62 126 82ZM169 72 190 76 191 83 178 81Z" fill="#1c2231"/>
    <path d="M92 43H104L141 56 150 58 139 58 101 44ZM15 56 52 51 67 53 49 54Z" fill="#ffc288"/>
    <path d="M165 64 184 68 188 72 174 69Z" fill="#ecfaff"/>`;
  const black = `<path d="M8 76 12 53 34 50 54 33Q79 28 104 31L130 50 181 53 191 59 189 82 179 87H19L8 83Z" fill="url(#ink)" stroke="#8a979e" stroke-width="1.5"/>
    <path d="M42 51 58 35Q76 32 102 35L124 51Z" fill="url(#glass)" stroke="#e3bf7b" stroke-width="2"/>
    <path d="M79 34V51" stroke="#d8b875" stroke-width="3"/>
    <path d="M15 55 181 57M130 81H64M175 82H188" fill="none" stroke="#e3bc73" stroke-width="1.6"/>
    <path d="M78 54V79M119 54V79M65 60H73M89 60H97" stroke="#91a8b4" stroke-width="1.4"/>
    <path d="M166 58H182V64H166Z" fill="#fff3c8"/>
    <path d="M13 55H20V67H11Z" fill="#c74b36"/>
    <path d="M183 55H191V81H183ZM182 53V46" fill="url(#brass)" stroke="#e4b971" stroke-width="1.3"/>
    <path d="M185 57V79M189 57V79" stroke="#524636"/>`;
  return `<ellipse cx="100" cy="96" rx="90" ry="5" fill="#071122" opacity=".28"/>
    ${kind === 'car' ? silver : kind === 'luxury' ? black : red}
    <path d="M10 84H190L177 89H18Z" fill="#0f1b2a"/>
    ${wheel(45, kind === 'luxury')}${wheel(151, kind === 'luxury')}`;
}

function palm(x: number, y: number, scale: number): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path d="M-5 0Q-1-34-15-57Q2-46 3 0Z" fill="#ac672d"/>
    <path d="M-13-54Q-27-70-43-49Q-28-56-13-51Q-39-49-34-28Q-27-43-12-48Q-15-35-9-30L-7-49Q11-48 13-37Q13-58-7-54Q4-63 15-56Q7-72-11-57Q-11-74-25-74Z" fill="#1e8a67"/>
    <path d="M-43-49Q-33-57-17-56L-13-52ZM-32-31Q-28-44-10-50L-16-46ZM-10-54Q2-60 13-37Q8-49-10-49Z" fill="#87ce7c"/>
  </g>`;
}

function villa(): string {
  return `${ground(85)}
    ${palm(40, 88, .87)}
    <path d="M41 88V48H62V25H159V54H172V88Z" fill="#efd7a9"/>
    <path d="M58 25H170V31H58ZM30 51H168V58H30ZM19 86H182V93H19Z" fill="#fff8e8"/>
    <path d="M58 31H162V35H58ZM30 58H168V62H30ZM19 92H182V96H19Z" fill="#a88668"/>
    <path d="M69 35H127V51H69ZM51 62H121V86H51ZM131 62H160V86H131Z" fill="url(#glass)"/>
    <path d="M72 36H94L73 50ZM108 36H123L104 50H90ZM53 64H85L64 84H53ZM96 64H116L96 85H72Z" fill="#73c1d9" opacity=".6"/>
    <path d="M88 35V51M108 35V51M70 62V86M94 62V86M148 62V86" stroke="#f2e6cd" stroke-width="2.3"/>
    <path d="M134 35V51M139 35V51M144 35V51M149 35V51M154 35V51" stroke="#91512c" stroke-width="3"/>
    <path d="M46 94H150L168 106H29Z" fill="url(#sea)" stroke="#b9e2dd" stroke-width="1.5"/>
    <path d="M57 98H91M103 101H141" stroke="#d7ffff" stroke-width="1.5"/>
    ${palm(176, 90, .8)}
    <path d="M16 89Q21 67 32 81Q39 70 53 89ZM149 92Q163 68 171 82Q183 71 189 92Z" fill="#488257"/>`;
}

function island(): string {
  return `<ellipse cx="100" cy="88" rx="91" ry="21" fill="url(#sea)"/>
    <ellipse cx="99" cy="86" rx="80" ry="15" fill="#a4f2df"/>
    <path d="M29 84Q58 61 86 65Q110 56 124 67Q138 64 164 78Q188 91 99 96Q63 97 29 84Z" fill="#ffe2a0" stroke="#fff5cf" stroke-width="1.5"/>
    <path d="M40 75Q50 56 65 63Q80 49 95 69Q119 54 126 72L99 79 72 74 52 80Z" fill="#44996c"/>
    <path d="M90 70V47H149V70Z" fill="#f3cb8c"/>
    <path d="M97 53H115V70H97ZM122 54H141V70H122Z" fill="url(#glass)"/>
    <path d="M82 51 102 34H132L155 51Z" fill="#8e4c2d"/>
    <path d="M82 48 100 31H133L156 48Z" fill="#d7803e"/>
    <path d="M85 72H151M119 70V79M147 72V84" stroke="#804b2a" stroke-width="3.8"/>
    ${palm(78, 78, .93)}
    <g transform="translate(161 80) scale(-1 1)">${palm(0, 0, .64)}</g>
    <path d="M9 80H36M26 95H54M67 102H110M122 98H134M163 87H185M29 88H58" stroke="#e8fff9" stroke-width="2" stroke-linecap="round"/>`;
}

function yacht(): string {
  return `<ellipse cx="103" cy="99" rx="88" ry="6" fill="#42b6c4" opacity=".6"/>
    <path d="M83 41V16M80 19H99M72 26H97M108 42 95 25" fill="none" stroke="#9cafbe" stroke-width="3"/>
    <path d="M80 40 76 29H87L99 40Z" fill="#eef1eb"/>
    <path d="M21 77 42 58 87 55 103 58 121 80Z" fill="#b8c7cc"/>
    <path d="M43 56 64 54 82 40H109L134 58Z" fill="url(#glass)"/>
    <path d="M43 55 65 61 75 68 26 69 24 75H148L129 56Z" fill="url(#glass)"/>
    <path d="M72 39H112L118 43H69ZM34 55 135 54 146 60 47 61ZM19 69H156L161 74 19 76Z" fill="#fffbea"/>
    <path d="M91 43 102 54H92L82 43ZM99 59 116 69H103L90 59Z" fill="url(#silver)"/>
    <path d="M12 75Q98 79 193 63Q186 82 164 95H25Z" fill="url(#silver)" stroke="#748597"/>
    <path d="M15 80Q92 87 188 68L180 80Q107 90 19 85Z" fill="url(#ink)"/>
    <path d="M28 96Q100 109 170 91L162 98 40 100Z" fill="#1a3843"/>
    <path d="M133 66 185 59M149 64V69M166 62V66M182 59V64" stroke="#92a8ba" stroke-width="1.6" fill="none"/>
    <path d="M38 83H102" stroke="#f0ca81" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="2 8"/>
    <path d="M5 97 28 98 38 101 73 99M120 101 159 100 184 93" stroke="#aee9e3" stroke-width="3" fill="none"/>`;
}

function jet(): string {
  return `${ground(71)}
    <g transform="rotate(-13 100 60)">
      <path d="M107 56 65 22 76 22 142 56Z" fill="#718ba4"/>
      <path d="M38 59 20 11 32 12 76 58Z" fill="url(#ink)" stroke="#7e929e" stroke-width="1.4"/>
      <path d="M27 28 44 25 50 32 30 36Z" fill="url(#brass)"/>
      <path d="M9 58 56 50H155Q170 50 178 59Q202 68 175 73Q125 79 64 74Z" fill="url(#silver)" stroke="#788897" stroke-width="1.4"/>
      <path d="M16 57 7 46 14 45 54 56Z" fill="#b3c8d6"/>
      <path d="M17 59Q111 66 185 64L190 68Q84 75 17 59Z" fill="#24415c"/>
      <path d="M17 59Q128 64 185 63" stroke="#ffcc77" stroke-width="2" fill="none"/>
      <path d="M157 53 165 54 176 59 162 59Z" fill="#153244"/>
      <path d="M85 57H148" stroke="#192e46" stroke-linecap="round" stroke-width="5" stroke-dasharray="1 9"/>
      <rect x="42" y="47" width="34" height="14" rx="5" fill="url(#silver)" stroke="#627b95"/>
      <ellipse cx="73" cy="54" rx="4" ry="6" fill="#10253a" stroke="#f3eee3" stroke-width="1.5"/>
      <path d="M104 65H135L69 94 56 94Z" fill="url(#silver)" stroke="#708ca4" stroke-width="1.4"/>
      <path d="M59 92 63 88 76 88 68 94H56Z" fill="#1d344c"/>
    </g>`;
}

function stadium(): string {
  return `${ground(71)}
    <path d="M38 52V21M162 52V21" stroke="#7f97a9" stroke-width="4"/>
    <path d="M26 23H50M150 23H174" stroke="#526a85" stroke-width="11"/>
    <path d="M27 23H50M151 23H174" stroke="#fff7c1" stroke-width="6" stroke-dasharray="4 2"/>
    <path d="M12 52Q100 21 188 52L168 91Q100 119 32 91Z" fill="url(#steel)" stroke="#96b3c2"/>
    <path d="M17 65Q100 103 183 65L177 77Q100 110 23 77Z" fill="#193e54"/>
    <path d="M28 65 41 94M45 71 54 98M63 75 69 102M81 78 84 103M100 78V104M119 78 116 103M137 75 131 102M155 71 146 98M172 65 159 94" stroke="#d9e6e9" stroke-width="3"/>
    <ellipse cx="100" cy="52" rx="88" ry="28" fill="#f7f8ef" stroke="#9aafbd" stroke-width="2"/>
    <ellipse cx="100" cy="52" rx="74" ry="21" fill="#284961" stroke="#afc5d3" stroke-width="2"/>
    <ellipse cx="100" cy="55" rx="65" ry="17" fill="#de714a"/>
    <ellipse cx="100" cy="58" rx="58" ry="14" fill="#4ba16d"/>
    <path d="M68 51H132L142 65H58ZM100 51V65" stroke="#d1f7cb" stroke-width="1.4" fill="none"/>
    <ellipse cx="100" cy="58" rx="9" ry="3" stroke="#d1f7cb" stroke-width="1.3" fill="none"/>
    ${glint(31, 21, .72)}${glint(162, 22, .68)}`;
}

const art = new Map<string, () => string>([
  ['gold', () => ground(78) + bar(23, 67) + bar(93, 67) + bar(58, 37) + glint(69, 45) + glint(161, 78, .7)],
  ['bitcoin', bitcoin], ['oil', oil], ['cash', cash], ['diamond', diamond],
  ['ring', ring], ['headphones', headphones], ['phone', phone], ['watch', watch], ['bag', bag],
  ['car', () => vehicle('car')], ['supercar', () => vehicle('supercar')], ['luxury', () => vehicle('luxury')],
  ['villa', villa], ['yacht', yacht], ['jet', jet], ['island', island], ['arena', stadium],
]);

// Inline SVG fragment identifiers are document-wide, including repeated items.
let instance = 0;

export function fortuneArt(id: string): string {
  const draw = art.get(id);
  if (!draw) return '';
  const prefix = `fortune-art-${++instance}-`;
  const used = new Set<string>();
  const shapes = draw().replace(/url\(#(\w+)\)/g, (_, name: string) => {
    used.add(name);
    return `url(#${prefix}${name})`;
  });
  const gradients = [...used].map(name => {
    const colors = finishes[name].split(' ');
    const stops = colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="#${color}"/>`);
    const horizontal = name === 'brass' || name === 'steel';
    return `<linearGradient id="${prefix}${name}" ${horizontal ? '' : 'x2="0" y2="1"'}>${stops.join('')}</linearGradient>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120" aria-hidden="true" focusable="false"><defs>${gradients.join('')}</defs>${shapes}</svg>`;
}
