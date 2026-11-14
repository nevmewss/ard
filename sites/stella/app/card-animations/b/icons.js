const LEAF = '#5DAE48'
const LEAF_DARK = '#3E8A3A'

const leaf = (x, y, rot, fill = LEAF, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="M0 0C2.5-3.5 7-4.5 10-3.5 8.5 0 4 1.8 0 0Z" fill="${fill}"/><path d="M0 0C3.5-1.4 6.5-2.2 9.4-3.3" stroke="#2F6E2C" stroke-width=".7" fill="none" stroke-linecap="round" opacity=".55"/></g>`

const ring = (n, r, cx, cy, fn) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    return fn(cx + Math.cos(a) * r, cy + Math.sin(a) * r, (a * 180) / Math.PI + 90)
  }).join('')

const slice = (rind, flesh, pith = '#FFF7E3') =>
  `<circle cx="16" cy="16" r="13" fill="${rind}"/><circle cx="16" cy="16" r="11.3" fill="${pith}"/><circle cx="16" cy="16" r="10.1" fill="${flesh}"/>` +
  ring(
    8,
    10,
    16,
    16,
    (x, y) => `<path d="M16 16L${x.toFixed(2)} ${y.toFixed(2)}" stroke="${pith}" stroke-width="1.3"/>`
  ) +
  `<circle cx="16" cy="16" r="1.8" fill="${pith}"/><path d="M8.5 10.5a10 10 0 0 1 5-3.4" stroke="#fff" stroke-width="1.2" stroke-linecap="round" fill="none" opacity=".6"/>`

const petals5 = (fill, edge, rx = 4.2, ry = 6.2, dist = 6, cx = 16, cy = 16) =>
  ring(
    5,
    dist,
    cx,
    cy,
    (x, y, deg) =>
      `<ellipse cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" rx="${rx}" ry="${ry}" transform="rotate(${deg.toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})" fill="${fill}"${edge ? ` stroke="${edge}" stroke-width=".8"` : ''}/>`
  )

const dots = (pts, r, fill, hi) =>
  pts
    .map(
      ([x, y]) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>` +
        (hi ? `<circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.3}" fill="${hi}"/>` : '')
    )
    .join('')

const BODY = {
  lemon:
    `<g transform="rotate(-28 16 18)"><ellipse cx="16" cy="18" rx="11" ry="7.8" fill="#F6CD2C"/><ellipse cx="4.9" cy="18" rx="2" ry="1.7" fill="#F6CD2C"/><ellipse cx="27.1" cy="18" rx="2" ry="1.7" fill="#F6CD2C"/><ellipse cx="13" cy="14.6" rx="4.5" ry="1.5" fill="#FCE79A"/></g>` +
    leaf(20, 9, -38),
  orange:
    `<circle cx="16" cy="18.5" r="11" fill="#F5901E"/><circle cx="12" cy="14.5" r="3" fill="#F9B45A"/>` +
    dots(
      [
        [19, 22],
        [22, 17],
        [14, 24],
        [20, 26],
      ],
      0.55,
      '#DB7712'
    ) +
    `<path d="M16 8v-2.5" stroke="#6B4A2B" stroke-width="1.4" stroke-linecap="round"/>` +
    leaf(16.5, 6.8, -25),
  bergamot: slice('#8DBF3A', '#DCE86C'),
  lime: slice('#4E9E2C', '#B4DA5A'),
  grapefruit: slice('#F39A5B', '#F06A79'),
  orangeSlice: slice('#F28A1D', '#F9B53D'),
  peach:
    `<path d="M16 9.5c-6.5-2-12 2.5-11 9.5.8 5.5 5.5 9 11 9s10.2-3.5 11-9c1-7-4.5-11.5-11-9.5Z" fill="#F9A56C"/><path d="M20 10.2c4.5 1.6 7.6 5.4 6.9 9.6-.4 2.6-1.8 4.8-4 6.3 2.4-4.6 1.4-11.4-2.9-15.9Z" fill="#F07A65"/><path d="M16 10c-1.6 4-1.6 9 .2 17" stroke="#E0705E" stroke-width="1" fill="none" stroke-linecap="round"/><ellipse cx="10.5" cy="15" rx="2.2" ry="3" fill="#FCC79A"/>` +
    leaf(16, 9.5, -40),
  pear:
    `<path d="M16 7c-3 0-4 3.5-4.2 6.3C11.6 16 7 18 7 22.3 7 26.5 11 29 16 29s9-2.5 9-6.7c0-4.3-4.6-6.3-4.8-9C20 10.5 19 7 16 7Z" fill="#C8D445"/><path d="M21 15.5c2 2 4 3.6 4 6.8 0 3.2-2.4 5.4-6.1 6.4 3.1-3.2 3.6-8.4 2.1-13.2Z" fill="#AABA2E"/><ellipse cx="12.3" cy="21" rx="2" ry="3" fill="#DFE78A"/><path d="M16 7.4c0-2 .6-3.4 1.6-4.4" stroke="#6B4A2B" stroke-width="1.4" stroke-linecap="round" fill="none"/>` +
    leaf(17, 5, -10, LEAF, 0.85),
  apple:
    `<path d="M16 10.5c-2.5-2-9-2.2-10.2 4.3C4.6 21.5 9 28.5 12.5 28.5c1.6 0 2.2-.8 3.5-.8s1.9.8 3.5.8c3.5 0 7.9-7 6.7-13.7C25 8.3 18.5 8.5 16 10.5Z" fill="#E5483F"/><path d="M22 10.4c2.6.9 4 3 4.2 4.4.9 5-1.6 10.2-4.4 12.6 2-5.3 2.5-11.4.2-17Z" fill="#C2332D"/><ellipse cx="10.5" cy="15.5" rx="2" ry="3" fill="#F2817A"/><path d="M16 10.5c0-2.5.7-4.3 2-5.5" stroke="#6B4A2B" stroke-width="1.4" stroke-linecap="round" fill="none"/>` +
    leaf(17.5, 7.5, -20, LEAF, 0.8),
  greenApple:
    `<path d="M16 10.5c-2.5-2-9-2.2-10.2 4.3C4.6 21.5 9 28.5 12.5 28.5c1.6 0 2.2-.8 3.5-.8s1.9.8 3.5.8c3.5 0 7.9-7 6.7-13.7C25 8.3 18.5 8.5 16 10.5Z" fill="#9CCB3F"/><path d="M22 10.4c2.6.9 4 3 4.2 4.4.9 5-1.6 10.2-4.4 12.6 2-5.3 2.5-11.4.2-17Z" fill="#7DAF2C"/><ellipse cx="10.5" cy="15.5" rx="2" ry="3" fill="#C7E482"/><path d="M16 10.5c0-2.5.7-4.3 2-5.5" stroke="#6B4A2B" stroke-width="1.4" stroke-linecap="round" fill="none"/>` +
    leaf(17.5, 7.5, -20, LEAF_DARK, 0.8),
  raspberry:
    dots(
      [
        [12, 13],
        [16, 12.3],
        [20, 13],
        [10, 17],
        [14, 16.5],
        [18, 16.5],
        [22, 17],
        [11.5, 21],
        [15.5, 20.6],
        [19.5, 20.6],
        [13.5, 24.6],
        [17.5, 24.6],
        [15.5, 28],
      ],
      2.6,
      '#D63A62',
      '#F07A98'
    ) + `<path d="M10.5 11c2-2.5 4-3 5.5-3s3.5.5 5.5 3c-2-.6-3.8-.6-5.5.4-1.7-1-3.5-1-5.5-.4Z" fill="${LEAF}"/>`,
  blackcurrant:
    `<path d="M16 4c0 5-3 8-6 11M16 4c1 5 4 7 7 10M16 4c.3 6 .3 10 0 14" stroke="#5B7A2E" stroke-width="1.2" fill="none" stroke-linecap="round"/>` +
    dots(
      [
        [9.5, 17.5],
        [22.5, 16.5],
        [16, 21.5],
        [11, 25],
        [21, 24.5],
      ],
      4,
      '#3B2350',
      '#8E6BB0'
    ),
  strawberry:
    `<path d="M16 29c-5-2.5-10-8-10-13.5C6 11.5 9.5 9.5 16 9.5s10 2 10 6c0 5.5-5 11-10 13.5Z" fill="#E8363F"/>` +
    dots(
      [
        [11, 14],
        [16, 13.5],
        [21, 14],
        [9.5, 18.5],
        [14, 18],
        [18.5, 18],
        [22.5, 18.5],
        [12, 22.5],
        [16.5, 22.5],
        [20.5, 22.5],
        [14.5, 26],
        [18, 26],
      ],
      0.7,
      '#FFE08A'
    ) +
    `<path d="M9 10.5l3.5-1 1-4 2.5 3.4L18.5 5.5l1 4 3.5 1-3.5 1.6-3.5-1-3.5 1Z" fill="${LEAF}"/>`,
  cherry:
    `<path d="M10.5 20C12 13 15 8 21 4.5M22 21c-1-6-1.5-11-1-16.5" stroke="#5B7A2E" stroke-width="1.4" fill="none" stroke-linecap="round"/>` +
    dots(
      [
        [10, 22.5],
        [21.5, 23],
      ],
      5.4,
      '#C8102E',
      '#F26A80'
    ) +
    leaf(21, 4.8, 20, LEAF, 0.9),
  pineapple: `<path d="M16 3l1.8 6 3.5-4.3-1 6 4.2-2.2-2.5 4.5H10l-2.5-4.5 4.2 2.2-1-6L14.2 9Z" fill="#4E9F3D"/><ellipse cx="16" cy="20.5" rx="8" ry="9.5" fill="#F4B630"/><path d="M9 15l13 13M8.6 20.5l9 8.6M11 12.6l12 11.8M23 15L10 28M23.4 20.5l-9 8.6M21 12.6L9 24.4" stroke="#C98A16" stroke-width="1" opacity=".75"/>`,
  coconut:
    `<circle cx="13" cy="15" r="10" fill="#7A4A2A"/><path d="M6 11l2 1M8 7.5l1.6 1.6M12 5.5l.4 2M17 6.5l-.8 1.8M5 16l2 .2M7 20.5l1.8-.8" stroke="#A4714A" stroke-width="1.1" stroke-linecap="round"/><circle cx="11" cy="13" r="1.3" fill="#4A2A16"/><circle cx="15" cy="13" r="1.3" fill="#4A2A16"/><circle cx="13" cy="16.5" r="1.3" fill="#4A2A16"/>` +
    `<path d="M15 21h14c0 4.6-3.1 8-7 8s-7-3.4-7-8Z" fill="#7A4A2A"/><path d="M16.4 21h11.2c0 3.6-2.5 6.4-5.6 6.4s-5.6-2.8-5.6-6.4Z" fill="#FFF8EE"/>`,
  watermelon:
    `<path d="M3 11h26c0 8-5.8 14.5-13 14.5S3 19 3 11Z" fill="#3E8E3A"/><path d="M5 11h22c0 6.8-4.9 12.3-11 12.3S5 17.8 5 11Z" fill="#EEF5C8"/><path d="M6.2 11h19.6c0 6-4.4 10.8-9.8 10.8S6.2 17 6.2 11Z" fill="#F04A5B"/>` +
    dots(
      [
        [11, 14],
        [16, 15.5],
        [21, 14],
        [13.5, 18.5],
        [18.5, 18.5],
      ],
      0.85,
      '#3A1F1F'
    ),
  melon: `<path d="M3 11h26c0 8-5.8 14.5-13 14.5S3 19 3 11Z" fill="#B8C46A"/><path d="M5 11h22c0 6.8-4.9 12.3-11 12.3S5 17.8 5 11Z" fill="#F7E3B0"/><path d="M6.4 11h19.2c0 5.9-4.3 10.6-9.6 10.6S6.4 16.9 6.4 11Z" fill="#F5A053"/><path d="M11 13.5c1.5 2 3 3 5 3s3.5-1 5-3" stroke="#F8D8A8" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  plum:
    `<ellipse cx="15.5" cy="18.5" rx="9.5" ry="10" fill="#6B2E73"/><path d="M15.5 9c-1.5 3.5-1.5 15 0 19" stroke="#4E1E55" stroke-width="1" fill="none"/><ellipse cx="11.3" cy="15" rx="2" ry="3.2" fill="#9A5AA3"/>` +
    leaf(16, 9, -35, LEAF, 0.9),
}

Object.assign(BODY, {
  rose:
    leaf(9, 24, 200, LEAF, 1.1) +
    leaf(23, 24, -20, LEAF, 1.1) +
    `<circle cx="16" cy="15" r="10.5" fill="#F0728A"/><circle cx="16" cy="15" r="7.6" fill="#E2475F"/><path d="M16 15.5c-2.2 0-2.6-2.8-.4-3.4 3.2-.8 5 2.4 3.6 4.8-1.8 3-7 2.6-7.8-1.2-.8-3.6 2.4-6.4 6-5.6" stroke="#B42C46" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M8.2 10.5c1.4-2.6 4-4.4 7-4.6M24 13.5c.4 3-1 5.8-3.4 7.4" stroke="#F7A3B3" stroke-width="1.1" fill="none" stroke-linecap="round"/>`,
  jasmine:
    leaf(6, 25, -40, LEAF, 1) +
    leaf(26, 26, 220, LEAF, 1) +
    petals5('#FFFDF6', '#D9C9A0', 3.2, 6.3, 6.8) +
    `<circle cx="16" cy="16" r="2.6" fill="#F3C33C"/>`,
  orangeBlossom:
    leaf(5, 24, -30, LEAF_DARK, 1.05) +
    petals5('#FFF5E2', '#EDC789', 4.6, 5.6, 6.2) +
    `<circle cx="16" cy="16" r="3.2" fill="#F59B2B"/>` +
    ring(6, 4.6, 16, 16, (x, y) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r=".9" fill="#D9821C"/>`),
  violet:
    leaf(8, 27, -60, LEAF, 1) +
    `<ellipse cx="11" cy="10" rx="4.6" ry="5.8" transform="rotate(-25 11 10)" fill="#8F63CC"/><ellipse cx="21" cy="10" rx="4.6" ry="5.8" transform="rotate(25 21 10)" fill="#8F63CC"/><ellipse cx="9" cy="17" rx="4.4" ry="4.8" fill="#7A4DBB"/><ellipse cx="23" cy="17" rx="4.4" ry="4.8" fill="#7A4DBB"/><ellipse cx="16" cy="21.5" rx="5.6" ry="5.4" fill="#5E3496"/><path d="M14 20.5l2 3.4 2-3.4" stroke="#C7A9F0" stroke-width="1" fill="none" stroke-linecap="round"/><circle cx="16" cy="16.5" r="2.2" fill="#F6D04D"/>`,
  peony:
    leaf(6, 27, -35, LEAF, 1) +
    leaf(26, 27, 215, LEAF, 1) +
    ring(9, 8.4, 16, 15.5, (x, y) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="4.6" fill="#F7A4BA"/>`) +
    `<circle cx="16" cy="15.5" r="8.6" fill="#F7A4BA"/>` +
    ring(6, 4.6, 16, 15.5, (x, y) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3.6" fill="#F07D9C"/>`) +
    `<circle cx="16" cy="15.5" r="3.8" fill="#E2577D"/><path d="M14 15c.6-1.4 2.6-1.8 3.8-.6" stroke="#F7A4BA" stroke-width="1" fill="none" stroke-linecap="round"/>`,
  lilyValley:
    `<path d="M5 29c0-9 3-15 8-19 4-3.2 8.6-4 12.6-3" stroke="#4E9F3D" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M9 29C6 22 7 14 11.5 9c-.8 7 0 13.5 3 20Z" fill="#6DBE45"/>` +
    [
      [13, 12],
      [18.6, 9.3],
      [24, 9],
    ]
      .map(
        ([x, y]) =>
          `<path d="M${x} ${y}v2.3" stroke="#4E9F3D" stroke-width="1"/><path d="M${x - 3.2} ${y + 7}c0-3.4 1.4-5 3.2-5s3.2 1.6 3.2 5l-1-.8-1.1 1-1.1-1-1.1 1-1.1-1Z" fill="#FFFFFF" stroke="#BFD4B0" stroke-width=".8"/>`
      )
      .join(''),
  lavender:
    `<path d="M16 30V12" stroke="#5D8F45" stroke-width="1.5" stroke-linecap="round"/>` +
    leaf(16, 26, 205, '#7FA65E', 0.9) +
    leaf(16, 24, -25, '#7FA65E', 0.9) +
    [
      [16, 3.5],
      [13.6, 6.5],
      [18.4, 6.5],
      [13.4, 10],
      [18.6, 10],
      [13.6, 13.5],
      [18.4, 13.5],
      [14, 17],
      [18, 17],
      [16, 20],
    ]
      .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.2" ry="2.6" fill="${y < 9 ? '#A88BE0' : '#8466C9'}"/>`)
      .join(''),
  iris:
    `<path d="M16 31V20" stroke="#4E9F3D" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M16 4c3 2.5 4 6 3 10l-3 2-3-2c-1-4 0-7.5 3-10Z" fill="#9C8CF2"/><path d="M13 13C8.5 8 5 9 4 11.5c-1 2.6 1 6.4 4.4 7.6 2.6.9 5 .3 7.6-1.6Z" fill="#6A57D3"/><path d="M19 13c4.5-5 8-4 9-1.5 1 2.6-1 6.4-4.4 7.6-2.6.9-5 .3-7.6-1.6Z" fill="#6A57D3"/><path d="M8 13.4c2.6.4 4.6 1.6 6 3.4M24 13.4c-2.6.4-4.6 1.6-6 3.4" stroke="#F4C842" stroke-width="1.6" stroke-linecap="round"/>`,
  magnolia:
    `<path d="M4 29c5-2 9-4 12-8" stroke="#7B5236" stroke-width="1.6" fill="none" stroke-linecap="round"/>` +
    `<path d="M16 22C9 21 6.5 15 8 9.5c4 1.5 7 5.5 8 12.5Z" fill="#EFA9C2"/><path d="M16 22c7-1 9.5-7 8-12.5-4 1.5-7 5.5-8 12.5Z" fill="#EFA9C2"/><path d="M16 22c-3.5-4-3.5-12 0-18 3.5 6 3.5 14 0 18Z" fill="#F8CFDD"/><path d="M16 22c-1.4-2-2-4-2-6.5M16 22c1.4-2 2-4 2-6.5" stroke="#E39AB4" stroke-width="1" fill="none" stroke-linecap="round"/>`,
  flower:
    leaf(6, 26, -35, LEAF, 1) +
    petals5('#F58EAE', null, 4.6, 5.8, 6.4) +
    `<circle cx="16" cy="16" r="3.4" fill="#FFD24D"/><circle cx="15" cy="15" r="1" fill="#FFE99A"/>`,
  orchid:
    petals5('#C79BE8', null, 4, 6.6, 6.6) +
    `<path d="M12.5 17.5c1 4.6 6 4.6 7 0-1.2.9-2.2 1.3-3.5 1.3s-2.3-.4-3.5-1.3Z" fill="#8B3FB8"/><circle cx="16" cy="15.5" r="2.4" fill="#F6E7A0"/>`,
})

Object.assign(BODY, {
  vanilla:
    `<path d="M5 28C10 20 17 12 27 5" stroke="#4A2C1D" stroke-width="2.6" stroke-linecap="round" fill="none"/><path d="M8.5 29.5C13 22 19 15.5 28 9.5" stroke="#5E3A26" stroke-width="2.4" stroke-linecap="round" fill="none"/>` +
    petals5('#FFF1C4', '#E5CF8E', 3, 4.6, 4.8, 11, 11) +
    `<circle cx="11" cy="11" r="2" fill="#E8B84A"/>`,
  tonka: [
    [11, 11, -30],
    [21, 13, 25],
    [15, 22, -5],
  ]
    .map(
      ([x, y, r]) =>
        `<g transform="rotate(${r} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="7.2" ry="3.8" fill="#5A3A26"/><path d="M${x - 5} ${y - 1}c2 1 4-.8 6 .2s3 .4 4-.4M${x - 4.5} ${y + 1.4}c2 .8 4-.6 6 .2" stroke="#8B6248" stroke-width=".8" fill="none" stroke-linecap="round"/></g>`
    )
    .join(''),
  coffee: [
    [11.5, 13, -35],
    [20.5, 19.5, 30],
  ]
    .map(
      ([x, y, r]) =>
        `<g transform="rotate(${r} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="6" ry="8" fill="#7A4A2B"/><ellipse cx="${x - 2}" cy="${y - 3}" rx="1.4" ry="2.4" fill="#A26E48"/><path d="M${x} ${y - 7}c-2.4 3-2.4 5 0 7s2.4 4 0 7" stroke="#3E2414" stroke-width="1.3" fill="none" stroke-linecap="round"/></g>`
    )
    .join(''),
  chocolate: `<g transform="rotate(-12 16 16)"><rect x="6" y="5" width="20" height="23" rx="2.4" fill="#6B3E26"/><path d="M6 12.6h20M6 20.3h20M16 5v23" stroke="#4E2B19" stroke-width="1.4"/><rect x="7.6" y="6.6" width="6.8" height="4.4" rx="1" fill="#8A5636"/></g>`,
  honey:
    ring(
      6,
      6.3,
      16,
      16.5,
      (x, y) =>
        `<path d="M${(x - 3.5).toFixed(2)} ${y.toFixed(2)}l1.75-3.03h3.5L${(x + 3.5).toFixed(2)} ${y.toFixed(2)}l-1.75 3.03h-3.5Z" fill="#F5B935" stroke="#D99016" stroke-width=".8"/>`
    ) +
    `<path d="M12.5 16.5l1.75-3.03h3.5l1.75 3.03-1.75 3.03h-3.5Z" fill="#F9CF62" stroke="#D99016" stroke-width=".8"/>`,
  candy: `<path d="M9.5 16L3 10.5v11ZM22.5 16L29 10.5v11Z" fill="#F7A6C4"/><circle cx="16" cy="16" r="7.5" fill="#EF5D93"/><path d="M11 12c2.5 0 3.5 8 5 8s2.5-8 5-8" stroke="#FFD3E3" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  nut: `<path d="M16 4c5.5 4 8 10 7 15.5-.9 5-3.8 8.5-7 8.5s-6.1-3.5-7-8.5C8 14 10.5 8 16 4Z" fill="#C68A55"/><path d="M16 6c-2.5 6-2.5 13 0 21" stroke="#A86D3C" stroke-width="1" fill="none"/><path d="M12 12c-.6 3-.4 6 .6 9M19.6 12.5c.5 3 .3 6-.6 8.6" stroke="#DDAA79" stroke-width="1" fill="none" stroke-linecap="round"/>`,
  cinnamon:
    [
      [6, 0],
      [12.5, -1.5],
      [19, 0],
    ]
      .map(
        ([x, d]) =>
          `<rect x="${x}" y="${5 + d}" width="6.4" height="22" rx="3.2" fill="#A3552D"/><path d="M${x + 1.6} ${7 + d}v18" stroke="#C47645" stroke-width="1.1" stroke-linecap="round"/>`
      )
      .join('') + `<ellipse cx="16" cy="18" rx="10.5" ry="2" fill="#E8C68E"/>`,
  cardamom: [
    [11, 15, -30],
    [21, 17, 25],
  ]
    .map(
      ([x, y, r]) =>
        `<g transform="rotate(${r} ${x} ${y})"><path d="M${x} ${y - 10}c4.5 3 5 14 0 20-5-6-4.5-17 0-20Z" fill="#9DBE5C"/><path d="M${x} ${y - 9}v18M${x - 2.4} ${y - 6}c-.8 4-.6 8 .6 12M${x + 2.4} ${y - 6}c.8 4 .6 8-.6 12" stroke="#7A9A3E" stroke-width=".8" fill="none" stroke-linecap="round"/></g>`
    )
    .join(''),
  pinkPepper:
    `<path d="M16 3c-1 6-4 9-7 11M16 3c1 5 4 8 8 9.5M16 3v12" stroke="#7E5B3A" stroke-width="1.1" fill="none" stroke-linecap="round"/>` +
    dots(
      [
        [9, 16],
        [15.5, 16],
        [22.5, 14.5],
        [12, 21.5],
        [19, 21],
        [24.5, 20],
        [15.5, 26.5],
        [9, 26],
        [22, 26.5],
      ],
      3.1,
      '#E9557A',
      '#F9A3B8'
    ),
  blackPepper: dots(
    [
      [10, 12],
      [16.5, 10.5],
      [22.5, 13],
      [8.5, 18.5],
      [15, 17.5],
      [21.5, 19],
      [11.5, 24.5],
      [18, 24.5],
      [24.5, 25],
    ],
    3.2,
    '#3A322D',
    '#7A6E66'
  ),
  ginger: `<path d="M4 20c0-3 2.5-4.5 5-4l1.5-4.5c1-2.6 4.6-2.4 5.2.4l.6 2.6 3.2-4.6c1.8-2.4 5.4-1 5 1.8l-.6 3.8c2.6.4 4.4 2.6 3.8 5.4-.6 3-3.2 4.4-6 4.4H9c-3 0-5-2-5-5.3Z" fill="#E2B56C"/><path d="M8 21c2 .6 4 .6 6 0M17 22c2 .5 4 .4 6-.4M13 15l1 2" stroke="#BF8E44" stroke-width="1" fill="none" stroke-linecap="round"/><circle cx="20.5" cy="9.3" r="1.4" fill="#F2D9A6"/>`,
  mint:
    `<path d="M16 31V11" stroke="#2E8B57" stroke-width="1.5" stroke-linecap="round"/>` +
    leaf(16, 13, -70, '#3DBE7A', 1.15) +
    leaf(16, 13, 250, '#3DBE7A', 1.15) +
    leaf(16, 21, -25, '#34A86B', 1.25) +
    leaf(16, 21, 205, '#34A86B', 1.25),
  leaf: `<path d="M6 27C5 15 12 6 27 5c0 14-8 22-21 22Z" fill="#6DBE45"/><path d="M6 27C11 20 16 15 24 8.5M12 21l-.5-5M16.5 16.5l3.6.2M15 18.5l-.4-5.2M19.5 13.5l3.4.4" stroke="#3F8A2E" stroke-width="1.1" fill="none" stroke-linecap="round"/>`,
  fern:
    `<path d="M8 29C12 20 17 12 26 4" stroke="#3E7F35" stroke-width="1.4" fill="none" stroke-linecap="round"/>` +
    [
      [10, 25],
      [12.5, 21.2],
      [15.2, 17.6],
      [18, 14.2],
      [21, 10.8],
      [24, 7.6],
    ]
      .map(([x, y], i) => {
        const s = 1 - i * 0.11
        return leaf(x, y, -100, '#5DAE48', s * 0.9) + leaf(x, y, 10, '#4E9F3D', s * 0.9)
      })
      .join(''),
  cedar: `<rect x="14.6" y="24" width="2.8" height="6" rx="1" fill="#7B4A2A"/><path d="M16 2l6 8h-3l6.5 7.5h-3.5L28 25H4l6-7.5H6.5L13 10h-3Z" fill="#2F7D5B"/><path d="M16 2l6 8h-3l6.5 7.5h-3.5L28 25H16Z" fill="#256A4C"/>`,
  wood: `<ellipse cx="16" cy="16" rx="13" ry="12" fill="#7B4A2A"/><ellipse cx="16" cy="16" rx="11.2" ry="10.2" fill="#D9A06A"/><ellipse cx="16" cy="16" rx="8" ry="7.2" fill="none" stroke="#B57A45" stroke-width="1.1"/><ellipse cx="16.4" cy="16.2" rx="4.8" ry="4.2" fill="none" stroke="#B57A45" stroke-width="1.1"/><circle cx="16.8" cy="16.4" r="1.4" fill="#B57A45"/><path d="M16 6.5l1.6 4.5" stroke="#B57A45" stroke-width="1" stroke-linecap="round"/>`,
  vetiver: `<path d="M9 30C9 21 5 13 3 8M13 30c0-9-1-17-3.5-24M16 30c0-10 1-18 2-26M19 30c0-8 3-15 7-21M23 30c0-6 3-11 6-14" stroke="#7FA34A" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M13 30c0-6 0-12 1.4-18M19 30c.4-6 2-11 4.6-15" stroke="#5C8236" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
  patchouli: `<path d="M16 30c-8-2-12-9-11-17C6 8 10 4 16 3c6 1 10 5 11 10 1 8-3 15-11 17Z" fill="#3F7A3B"/><path d="M5.6 11l-1.8 1.4M4.8 16.6l-1.7.6M5.8 22l-1.4.2M26.4 11l1.8 1.4M27.2 16.6l1.7.6M26.2 22l1.4.2" stroke="#3F7A3B" stroke-width="1.6" stroke-linecap="round"/><path d="M16 6v24M16 12l-5-3M16 12l5-3M16 18l-6-3.4M16 18l6-3.4M16 24l-5-3M16 24l5-3" stroke="#6FA765" stroke-width="1" fill="none" stroke-linecap="round"/>`,
  leather: `<path d="M7 5c3 1.5 6 1.5 9 0 3 1.5 6 1.5 9 0 1.6 4 1.6 7 0 9 1.6 3 1.6 7 0 9 1.6 2 1.6 3 0 4-3-1.5-6-1.5-9 0-3-1.5-6-1.5-9 0-1.6-1-1.6-2 0-4-1.6-2-1.6-6 0-9-1.6-2-1.6-5 0-9Z" fill="#8B5A35"/><path d="M9.5 8.5c2.2.8 4.4.8 6.5 0 2.2.8 4.4.8 6.5 0 1 3 1 5.6 0 7.4 1 2.4 1 5.4 0 7.6-2.1-.8-4.3-.8-6.5 0-2.1-.8-4.3-.8-6.5 0-1-2.2-1-5.2 0-7.6-1-1.8-1-4.4 0-7.4Z" fill="none" stroke="#D9A672" stroke-width=".9" stroke-dasharray="1.6 1.2"/>`,
  tobacco: `<path d="M16 2c6 5 9 12 7 20-1.5 5-4 7.5-7 8-3-.5-5.5-3-7-8C7 14 10 7 16 2Z" fill="#A86E35"/><path d="M16 4v26M16 11l-4-2.5M16 11l4-2.5M16 17l-5-3M16 17l5-3M16 23l-4.5-3M16 23l4.5-3" stroke="#7D4E22" stroke-width="1" fill="none" stroke-linecap="round"/>`,
  musk:
    `<circle cx="11" cy="19" r="6.5" fill="#EADFF7"/><circle cx="19" cy="17" r="8" fill="#EADFF7"/><circle cx="23.5" cy="21.5" r="5" fill="#E1D3F3"/><rect x="7" y="19.5" width="20" height="7.2" rx="3.6" fill="#E1D3F3"/>` +
    `<path d="M10 4l1.2 3.3L14.5 8.5l-3.3 1.2L10 13l-1.2-3.3L5.5 8.5l3.3-1.2Z" fill="#B48DE6"/><path d="M24 6l.7 1.8 1.8.7-1.8.7L24 11l-.7-1.8-1.8-.7 1.8-.7Z" fill="#CDB2F0"/>`,
  amber: `<path d="M9 5h14l6 8-13 16L3 13Z" fill="#EBA43B"/><path d="M3 13h26M9 5l3.5 8L16 29M23 5l-3.5 8L16 29M12.5 13L16 5l3.5 8" stroke="#C47A1C" stroke-width="1" fill="none" stroke-linejoin="round"/><path d="M9 5l3.5 8H3Z" fill="#F7C96E"/><path d="M12.5 13L16 5l3.5 8Z" fill="#F4B957"/>`,
  wave: `<path d="M2 21c3.5 0 4-6 9.5-9.5C17 8 23 9.5 25.5 13c-3-1.5-6.5-.5-7.5 2.5-1 3.2 2 5.5 5 4.5 3-.8 4.6-.5 7 1v6H2Z" fill="#3FA2DE"/><path d="M2 25.5c3 0 4.5-2 7.5-2s4.5 2 7.5 2 4.5-2 7.5-2 3.5 1 5.5 2V30H2Z" fill="#2385C4"/><path d="M18.2 15.5c1-3 4.5-4 7.3-2.5" stroke="#CFEAFB" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
})

export const iconNames = Object.keys(BODY)

export const iconSvg = name =>
  `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${BODY[name] || BODY.flower}</svg>`

// First match wins, so longer and more specific stems come before short ones.
const NOTE_RULES = [
  ['апельсиновий цвіт', 'orangeBlossom'],
  ['цвіт апельсин', 'orangeBlossom'],
  ['флердоранж', 'orangeBlossom'],
  ['неролі', 'orangeBlossom'],
  ['петітгрейн', 'orangeBlossom'],
  ['рожевий перець', 'pinkPepper'],
  ['червоний перець', 'pinkPepper'],
  ['перець', 'blackPepper'],
  ['перц', 'blackPepper'],
  ['зелене яблук', 'greenApple'],
  ['зелених яблук', 'greenApple'],
  ['яблук', 'apple'],
  ['чорна смородин', 'blackcurrant'],
  ['смородин', 'blackcurrant'],
  ['ожин', 'blackcurrant'],
  ['чорниц', 'blackcurrant'],
  ['лохин', 'blackcurrant'],
  ['касис', 'blackcurrant'],
  ['малин', 'raspberry'],
  ['ягід', 'raspberry'],
  ['ягод', 'raspberry'],
  ['журавлин', 'raspberry'],
  ['полуниц', 'strawberry'],
  ['суниц', 'strawberry'],
  ['вишн', 'cherry'],
  ['черешн', 'cherry'],
  ['лимон', 'lemon'],
  ['цитрус', 'lemon'],
  ['цедр', 'lemon'],
  ['юдзу', 'lemon'],
  ['лайм', 'lime'],
  ['бергамот', 'bergamot'],
  ['грейпфрут', 'grapefruit'],
  ['помело', 'grapefruit'],
  ['мандарин', 'orange'],
  ['апельсин', 'orange'],
  ['клементин', 'orange'],
  ['танжерин', 'orange'],
  ['кумкват', 'orangeSlice'],
  ['померан', 'orangeSlice'],
  ['персик', 'peach'],
  ['абрикос', 'peach'],
  ['нектарин', 'peach'],
  ['манго', 'peach'],
  ['груш', 'pear'],
  ['ананас', 'pineapple'],
  ['кокос', 'coconut'],
  ['кавун', 'watermelon'],
  ['дин', 'melon'],
  ['слив', 'plum'],
  ['чорнослив', 'plum'],
  ['інжир', 'plum'],
  ['троянд', 'rose'],
  ['роза', 'rose'],
  ['жасмин', 'jasmine'],
  ['самбак', 'jasmine'],
  ['тубероз', 'jasmine'],
  ['гарден', 'jasmine'],
  ['лілі', 'jasmine'],
  ['франжипан', 'jasmine'],
  ['іланг', 'jasmine'],
  ['фіалк', 'violet'],
  ['півоні', 'peony'],
  ['конвалі', 'lilyValley'],
  ['лаванд', 'lavender'],
  ['ірис', 'iris'],
  ['магнолі', 'magnolia'],
  ['орхіде', 'orchid'],
  ['геліотроп', 'orchid'],
  ['фрезі', 'flower'],
  ['гібіскус', 'flower'],
  ['мімоз', 'flower'],
  ['герань', 'flower'],
  ['гераніум', 'flower'],
  ['квіт', 'flower'],
  ['цвіт', 'flower'],
  ['гвоздик', 'cinnamon'],
  ['ваніл', 'vanilla'],
  ['тонка', 'tonka'],
  ['тонко', 'tonka'],
  ['боби', 'tonka'],
  ['кумарин', 'tonka'],
  ['кава', 'coffee'],
  ['кави', 'coffee'],
  ['кавов', 'coffee'],
  ['капучино', 'coffee'],
  ['еспресо', 'coffee'],
  ['шоколад', 'chocolate'],
  ['какао', 'chocolate'],
  ['мед', 'honey'],
  ['карамел', 'candy'],
  ['цукор', 'candy'],
  ['цукров', 'candy'],
  ['солод', 'candy'],
  ['зефір', 'candy'],
  ['безе', 'candy'],
  ['пралін', 'nut'],
  ['мигдал', 'nut'],
  ['горіх', 'nut'],
  ['горох', 'nut'],
  ['фісташ', 'nut'],
  ['фундук', 'nut'],
  ['мускатн', 'nut'],
  ['кориц', 'cinnamon'],
  ['кардамон', 'cardamom'],
  ['імбир', 'ginger'],
  ['шафран', 'amber'],
  ["м'ят", 'mint'],
  ['базилік', 'leaf'],
  ['шавлі', 'leaf'],
  ['розмарин', 'leaf'],
  ['полин', 'leaf'],
  ['чай', 'leaf'],
  ['трав', 'leaf'],
  ['зелен', 'leaf'],
  ['листя', 'leaf'],
  ['галбан', 'leaf'],
  ['бамбук', 'leaf'],
  ['фіалкове листя', 'leaf'],
  ['мох', 'fern'],
  ['папорот', 'fern'],
  ['кедр', 'cedar'],
  ['сосн', 'cedar'],
  ['ялиц', 'cedar'],
  ['хвої', 'cedar'],
  ['хвоя', 'cedar'],
  ['кипарис', 'cedar'],
  ['ялівц', 'cedar'],
  ['сандал', 'wood'],
  ['дерев', 'wood'],
  ['уд', 'wood'],
  ['агар', 'wood'],
  ['гваяк', 'wood'],
  ['берез', 'wood'],
  ['кашмеран', 'wood'],
  ['ветивер', 'vetiver'],
  ['пачул', 'patchouli'],
  ['мускус', 'musk'],
  ['пудр', 'musk'],
  ['альдегід', 'musk'],
  ['амбретт', 'musk'],
  ['амбр', 'amber'],
  ['бурштин', 'amber'],
  ['ладан', 'amber'],
  ['смол', 'amber'],
  ['мирр', 'amber'],
  ['бензоїн', 'amber'],
  ['лабданум', 'amber'],
  ['ром', 'amber'],
  ['коньяк', 'amber'],
  ['віскі', 'amber'],
  ['морськ', 'wave'],
  ['вод', 'wave'],
  ['озон', 'wave'],
  ['океан', 'wave'],
  ['бриз', 'wave'],
  ['сіль', 'wave'],
  ['солон', 'wave'],
  ['шкір', 'leather'],
  ['замш', 'leather'],
  ['тютюн', 'tobacco'],
  ['османтус', 'flower'],
  ['лотос', 'flower'],
  ['жасмін', 'jasmine'],
  ['бузок', 'lavender'],
  ['нарцис', 'flower'],
  ['цикламен', 'flower'],
  ['гіацинт', 'lavender'],
  ['жимолост', 'flower'],
  ['резед', 'flower'],
  ['шипшин', 'rose'],
  ['страстоцвіт', 'flower'],
  ['глід', 'flower'],
  ['коріандр', 'blackPepper'],
  ['спеці', 'cinnamon'],
  ['кмин', 'cardamom'],
  ['аніс', 'cardamom'],
  ['лічі', 'raspberry'],
  ['маракуй', 'peach'],
  ['маракуя', 'peach'],
  ['гранат', 'cherry'],
  ['ревін', 'leaf'],
  ['айва', 'pear'],
  ['ківі', 'lime'],
  ['фруктов', 'apple'],
  ['олібанум', 'amber'],
  ['бальзам', 'amber'],
  ['лікер', 'amber'],
  ['джин', 'cedar'],
  ['ялівець', 'cedar'],
  ['кіпаріс', 'cedar'],
  ['ветівер', 'vetiver'],
  ['нагармот', 'vetiver'],
  ['очерет', 'vetiver'],
  ['палісандр', 'wood'],
  ['махагоні', 'wood'],
  ['гуаяк', 'wood'],
  ['акігалавуд', 'wood'],
  ['iso e super', 'wood'],
  ['юзу', 'lemon'],
  ['петіт-грейн', 'orangeBlossom'],
  ['лист', 'leaf'],
  ['гальбанум', 'leaf'],
  ['кактус', 'leaf'],
  ['молок', 'candy'],
]

const GROUP_RULES = [
  ['квітк', 'flower'],
  ['фрукт', 'apple'],
  ['дерев', 'wood'],
  ['східн', 'amber'],
  ['фужер', 'fern'],
  ['мускус', 'musk'],
  ['прян', 'cinnamon'],
  ['гурман', 'vanilla'],
  ['цитрус', 'lemon'],
  ['шипр', 'patchouli'],
  ['вод', 'wave'],
  ['солодк', 'candy'],
  ['зелен', 'leaf'],
  ['шкір', 'leather'],
]

const FALLBACK = ['flower', 'leaf', 'musk', 'amber', 'wood']

const norm = s =>
  String(s || '')
    .toLowerCase()
    .replace(/[’ʼ`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

// Stem must start a word, so "уд" (oud) does not match inside "пудра" and "дин" only means melon.
const startsWord = (text, stem) => {
  let i = text.indexOf(stem)
  while (i !== -1) {
    if (i === 0 || /[\s\-'(«"/,]/.test(text[i - 1])) {
      return true
    }
    i = text.indexOf(stem, i + 1)
  }
  return false
}

const ruleIcon = (text, rules) => {
  for (const [stem, icon] of rules) {
    if (startsWord(text, stem)) {
      return icon
    }
  }
  return null
}

export function parseNotes(descriptionHtml) {
  const text = String(descriptionHtml || '')
    .replace(/<br\s*\/?>\s*(<br\s*\/?>\s*)+/gi, '\n')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;|&apos;/g, "'")
  const tiers = { top: [], mid: [], base: [] }
  for (const raw of text.split('\n')) {
    const line = norm(raw)
    const m = line.match(/^(початков|верхн|середн|серцев|кінцев|базов|нижн)[^-–—:]*ноти?\s*[-–—:]\s*(.+)$/)
    if (!m) {
      continue
    }
    const tier = /^(початков|верхн)/.test(m[1]) ? 'top' : /^(середн|серцев)/.test(m[1]) ? 'mid' : 'base'
    tiers[tier].push(
      ...m[2]
        .split(/[/,;]| і | та /)
        .map(s => s.trim())
        .filter(Boolean)
    )
  }
  return tiers
}

export function pickIcons(product, max = 5, min = 3) {
  const tiers = parseNotes(product && product.descriptionHtml)
  const picked = []
  const add = (icon, label) => {
    if (icon && picked.length < max && !picked.some(p => p.icon === icon)) {
      picked.push({ icon, label })
    }
  }
  const lists = [tiers.top, tiers.mid, tiers.base]
  const longest = Math.max(...lists.map(l => l.length))
  for (let i = 0; i < longest; i++) {
    for (const l of lists) {
      if (l[i]) {
        add(ruleIcon(l[i], NOTE_RULES), l[i])
      }
    }
  }
  for (const g of (product && product.aromaGroups) || []) {
    if (picked.length < min) {
      add(ruleIcon(norm(g), GROUP_RULES), norm(g))
    }
  }
  for (const f of FALLBACK) {
    if (picked.length < min) {
      add(f, '')
    }
  }
  return picked
}

const LABELS = {
  lemon: 'лимон',
  orange: 'апельсин',
  bergamot: 'бергамот',
  lime: 'лайм',
  grapefruit: 'грейпфрут',
  orangeSlice: 'цитрус',
  peach: 'персик',
  pear: 'груша',
  apple: 'яблуко',
  greenApple: 'яблуко',
  raspberry: 'малина',
  blackcurrant: 'смородина',
  strawberry: 'полуниця',
  cherry: 'вишня',
  pineapple: 'ананас',
  coconut: 'кокос',
  watermelon: 'кавун',
  melon: 'диня',
  plum: 'слива',
  rose: 'троянда',
  jasmine: 'жасмин',
  orangeBlossom: 'апельсиновий цвіт',
  violet: 'фіалка',
  peony: 'півонія',
  lilyValley: 'конвалія',
  lavender: 'лаванда',
  iris: 'ірис',
  magnolia: 'магнолія',
  flower: 'квіти',
  orchid: 'орхідея',
  vanilla: 'ваніль',
  tonka: 'боби тонка',
  coffee: 'кава',
  chocolate: 'шоколад',
  honey: 'мед',
  candy: 'солодощі',
  nut: 'горіх',
  cinnamon: 'кориця',
  cardamom: 'кардамон',
  pinkPepper: 'рожевий перець',
  blackPepper: 'перець',
  ginger: 'імбир',
  mint: "м'ята",
  leaf: 'зелень',
  fern: 'мох',
  cedar: 'кедр',
  wood: 'дерево',
  vetiver: 'ветивер',
  patchouli: 'пачулі',
  leather: 'шкіра',
  tobacco: 'тютюн',
  musk: 'мускус',
  amber: 'амбра',
  wave: 'море',
}

export const iconLabel = name => LABELS[name] || ''
