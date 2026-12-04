/* =====================================================================
   DRINK ILLUSTRATIONS
   Simple drawn pictures for the drinks that do not have a real photo yet.
   Each one is a small SVG image turned into a "data address", so it works
   anywhere an <img src="..."> works and needs no internet or image file.
   To use a real photo instead, replace the picture address of that drink
   (the `image:` line) with your photo's address.
   ===================================================================== */

const CUP = "M350 230 L650 230 L608 622 Q606 640 588 640 L412 640 Q394 640 392 622 Z";
const GLASS = "M360 300 L640 300 L598 624 Q596 642 578 642 L422 642 Q404 642 402 624 Z";

const wrap = (bg: string, glow: string, body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid slice">` +
      `<rect width="1000" height="720" fill="${bg}"/>` +
      `<circle cx="500" cy="390" r="310" fill="${glow}"/>` +
      `<ellipse cx="500" cy="662" rx="200" ry="26" fill="#4a2c1d" opacity="0.16"/>` +
      body +
      `</svg>`,
  )}`;

const ice = (x: number, y: number, rotate: number) =>
  `<rect x="${x}" y="${y}" width="74" height="74" rx="16" transform="rotate(${rotate} ${x + 37} ${y + 37})" fill="#fff" fill-opacity="0.38" stroke="#fff" stroke-opacity="0.75" stroke-width="3"/>`;

const pearls = (color = "#2b1a12") => {
  const spots: [number, number][] = [
    [425, 612],
    [458, 616],
    [492, 612],
    [526, 616],
    [560, 612],
    [442, 584],
    [476, 588],
    [510, 584],
    [544, 588],
    [460, 556],
    [494, 560],
    [528, 556],
  ];
  return spots
    .map(
      ([x, y]) =>
        `<circle cx="${x}" cy="${y}" r="17" fill="${color}"/><circle cx="${x - 5}" cy="${y - 6}" r="4.5" fill="#fff" opacity="0.35"/>`,
    )
    .join("");
};

const straw = (color = "#e0a526") =>
  `<line x1="552" y1="92" x2="506" y2="596" stroke="${color}" stroke-width="22" stroke-linecap="round"/>` +
  `<line x1="552" y1="92" x2="506" y2="596" stroke="#fff" stroke-width="22" stroke-linecap="round" stroke-dasharray="24 36" opacity="0.65"/>`;

const lid = () =>
  `<rect x="336" y="200" width="328" height="36" rx="16" fill="#fffaf0" stroke="#e7d8bd" stroke-width="3"/>` +
  `<path d="M372 204 Q500 118 628 204 Z" fill="#fffaf0" fill-opacity="0.55" stroke="#e7d8bd" stroke-width="3"/>`;

const cupShell = () =>
  `<path d="${CUP}" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-opacity="0.8" stroke-width="4"/>` +
  `<path d="M374 268 L400 596" stroke="#fff" stroke-width="14" stroke-linecap="round" opacity="0.4"/>`;

const inCup = (content: string) =>
  `<clipPath id="c"><path d="${CUP}"/></clipPath><g clip-path="url(#c)">${content}</g>`;

const whippedCream = (y: number) =>
  `<ellipse cx="500" cy="${y}" rx="150" ry="44" fill="#fffdf6" stroke="#eadfc8" stroke-width="3"/>` +
  `<ellipse cx="500" cy="${y - 38}" rx="112" ry="38" fill="#fffdf6" stroke="#eadfc8" stroke-width="3"/>` +
  `<ellipse cx="500" cy="${y - 72}" rx="72" ry="32" fill="#fffdf6" stroke="#eadfc8" stroke-width="3"/>` +
  `<path d="M470 ${y - 96} Q500 ${y - 150} 530 ${y - 96} Z" fill="#fffdf6" stroke="#eadfc8" stroke-width="3"/>`;

export const drinkArt = {
  classicMilkTea: wrap(
    "#f3e6ce",
    "#f9f0de",
    inCup(
      `<rect x="330" y="285" width="340" height="370" fill="#d9b48b"/>` +
        `<rect x="330" y="285" width="340" height="26" fill="#e7c9a5"/>` +
        ice(405, 330, -12) +
        ice(500, 360, 14) +
        ice(440, 440, 6) +
        pearls(),
    ) +
      cupShell() +
      straw() +
      lid(),
  ),

  brownSugarMilkTea: wrap(
    "#efdcbd",
    "#f7ead2",
    inCup(
      `<rect x="330" y="285" width="340" height="370" fill="#fff4e1"/>` +
        `<path d="M382 285 C412 360 372 450 398 560" stroke="#8a4b22" stroke-width="24" fill="none" stroke-linecap="round" opacity="0.9"/>` +
        `<path d="M452 285 C428 370 470 450 440 540" stroke="#8a4b22" stroke-width="22" fill="none" stroke-linecap="round" opacity="0.85"/>` +
        `<path d="M548 285 C574 360 530 450 560 540" stroke="#8a4b22" stroke-width="22" fill="none" stroke-linecap="round" opacity="0.85"/>` +
        `<path d="M620 285 C596 370 636 450 606 560" stroke="#8a4b22" stroke-width="24" fill="none" stroke-linecap="round" opacity="0.9"/>` +
        `<rect x="330" y="548" width="340" height="110" fill="#7a3f1c"/>` +
        pearls("#2b1a12"),
    ) +
      cupShell() +
      straw("#4a2c1d") +
      lid(),
  ),

  icedCaramelMacchiato: wrap(
    "#f1dfc4",
    "#f8eddc",
    inCup(
      `<rect x="330" y="285" width="340" height="370" fill="#fff0da"/>` +
        `<rect x="330" y="285" width="340" height="104" fill="#5a3420"/>` +
        `<path d="M330 389 Q420 372 500 392 T670 384 L670 410 L330 410 Z" fill="#8d5b36" opacity="0.7"/>` +
        `<path d="M350 300 L420 340 L470 296 L540 342 L590 298 L650 338" stroke="#d99a3d" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
        ice(404, 430, -10) +
        ice(500, 470, 12) +
        ice(430, 540, 4),
    ) +
      cupShell() +
      straw() +
      lid(),
  ),

  icedAmericano: wrap(
    "#e6d3b7",
    "#f0e3cc",
    inCup(
      `<rect x="330" y="285" width="340" height="370" fill="#3a2216"/>` +
        `<rect x="330" y="285" width="340" height="30" fill="#7a4e2e"/>` +
        ice(404, 340, -10) +
        ice(500, 380, 14) +
        ice(430, 470, 6) +
        ice(520, 530, -8),
    ) +
      cupShell() +
      straw("#4a2c1d") +
      lid(),
  ),

  cokeFloat: wrap(
    "#f6dccf",
    "#fbe9df",
    `<clipPath id="g"><path d="${GLASS}"/></clipPath>` +
      `<g clip-path="url(#g)">` +
      `<rect x="340" y="318" width="330" height="340" fill="#2a1510"/>` +
      [
        [430, 400, 9],
        [470, 470, 6],
        [540, 430, 8],
        [580, 520, 7],
        [450, 560, 8],
        [520, 590, 6],
        [600, 380, 6],
      ]
        .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="0.28"/>`)
        .join("") +
      `</g>` +
      `<path d="${GLASS}" fill="#fff" fill-opacity="0.16" stroke="#fff" stroke-opacity="0.85" stroke-width="5"/>` +
      `<path d="M382 340 L404 596" stroke="#fff" stroke-width="14" stroke-linecap="round" opacity="0.4"/>` +
      `<rect x="404" y="618" width="194" height="26" rx="12" fill="#fff" fill-opacity="0.35"/>` +
      `<line x1="590" y1="96" x2="520" y2="560" stroke="#c0392b" stroke-width="20" stroke-linecap="round"/>` +
      `<line x1="590" y1="96" x2="520" y2="560" stroke="#fff" stroke-width="20" stroke-linecap="round" stroke-dasharray="22 34" opacity="0.7"/>` +
      `<circle cx="500" cy="262" r="112" fill="#fff4d8" stroke="#ead9b0" stroke-width="4"/>` +
      `<circle cx="452" cy="222" r="30" fill="#fff" opacity="0.5"/>` +
      `<path d="M388 292 Q402 352 420 300 Q440 372 462 308 Q490 380 510 312 Q536 370 556 306 Q582 356 596 300 L600 292 Z" fill="#fff4d8" stroke="#ead9b0" stroke-width="4" stroke-linejoin="round"/>` +
      `<circle cx="476" cy="152" r="24" fill="#c0392b"/><path d="M476 130 Q490 96 520 90" stroke="#2f6b3a" stroke-width="7" fill="none" stroke-linecap="round"/>`,
  ),

  lemonIcedTea: wrap(
    "#f6ecc8",
    "#fbf4dc",
    inCup(
      `<rect x="330" y="285" width="340" height="370" fill="#c47a1e"/>` +
        `<rect x="330" y="285" width="340" height="120" fill="#d99a3d" opacity="0.65"/>` +
        ice(404, 330, -12) +
        ice(504, 372, 14) +
        ice(432, 460, 6) +
        ice(540, 520, -6),
    ) +
      cupShell() +
      straw("#8a5a00") +
      lid() +
      `<circle cx="660" cy="232" r="62" fill="#f7d54a" stroke="#e5b92c" stroke-width="5"/>` +
      `<circle cx="660" cy="232" r="46" fill="#fbe88a"/>` +
      [0, 60, 120, 180, 240, 300]
        .map(
          (a) =>
            `<line x1="660" y1="232" x2="${660 + 46 * Math.cos((a * Math.PI) / 180)}" y2="${232 + 46 * Math.sin((a * Math.PI) / 180)}" stroke="#f1c93a" stroke-width="4"/>`,
        )
        .join("") +
      `<path d="M330 214 Q300 160 360 150 Q350 190 330 214 Z" fill="#3f8a4a"/><path d="M310 200 Q320 140 380 160 Q360 200 310 200 Z" fill="#4da35a" opacity="0.9"/>`,
  ),

  strawberryMilkshake: wrap(
    "#f9e2e4",
    "#fcecee",
    inCup(
      `<rect x="330" y="285" width="340" height="370" fill="#f3a2b6"/>` +
        `<rect x="330" y="285" width="340" height="140" fill="#f8bccb" opacity="0.7"/>` +
        [
          [420, 520, 7],
          [480, 470, 6],
          [560, 560, 8],
          [590, 420, 6],
        ]
          .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e4687f" opacity="0.5"/>`)
          .join(""),
    ) +
      cupShell() +
      `<line x1="540" y1="80" x2="508" y2="580" stroke="#e4687f" stroke-width="22" stroke-linecap="round"/>` +
      `<line x1="540" y1="80" x2="508" y2="580" stroke="#fff" stroke-width="22" stroke-linecap="round" stroke-dasharray="24 36" opacity="0.7"/>` +
      `<rect x="336" y="222" width="328" height="20" rx="10" fill="#fff" fill-opacity="0.6" stroke="#fff"/>` +
      whippedCream(236) +
      `<path d="M500 108 C470 70 424 96 440 134 C452 162 486 176 500 190 C514 176 548 162 560 134 C576 96 530 70 500 108 Z" fill="#e0334f" transform="translate(0 -4) scale(0.82) translate(110 4)"/>`,
  ),

  mochaFrappe: wrap(
    "#e9d3bd",
    "#f2e3d2",
    inCup(
      `<rect x="330" y="285" width="340" height="370" fill="#9a6444"/>` +
        `<rect x="330" y="285" width="340" height="150" fill="#b17a57" opacity="0.7"/>` +
        [
          [410, 470, 9],
          [470, 540, 7],
          [540, 480, 10],
          [590, 560, 7],
          [450, 380, 6],
          [580, 350, 7],
        ]
          .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="0.2"/>`)
          .join("") +
        `<path d="M340 320 Q420 360 500 320 T660 330" stroke="#4a2c1d" stroke-width="12" fill="none" stroke-linecap="round" opacity="0.8"/>` +
        `<path d="M340 380 Q420 420 500 380 T660 390" stroke="#4a2c1d" stroke-width="12" fill="none" stroke-linecap="round" opacity="0.8"/>`,
    ) +
      cupShell() +
      straw("#e0a526") +
      `<rect x="336" y="222" width="328" height="20" rx="10" fill="#fff" fill-opacity="0.6" stroke="#fff"/>` +
      whippedCream(236) +
      `<path d="M430 206 Q470 160 500 190 T580 176" stroke="#4a2c1d" stroke-width="10" fill="none" stroke-linecap="round"/>` +
      `<path d="M452 168 Q490 130 520 154 T570 140" stroke="#4a2c1d" stroke-width="9" fill="none" stroke-linecap="round"/>`,
  ),
};
