// Flat note icons, viewBox 24x24, drawn for 20-36 px.

const petals = (n, dist, rx, ry, fill, stroke, rot = 0) => {
  let s = ''
  for (let i = 0; i < n; i++) {
    const a = rot + (360 / n) * i
    s += `<ellipse cx="12" cy="${12 - dist}" rx="${rx}" ry="${ry}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width=".8"` : ''} transform="rotate(${a} 12 12)"/>`
  }
  return s
}

const slice = (rind, pith, flesh) => {
  let seg = ''
  for (let i = 0; i < 8; i++) {
    seg += `<path d="M12 12V4.6" stroke="${pith}" stroke-width="1.1" transform="rotate(${i * 45 + 22.5} 12 12)"/>`
  }
  return `<circle cx="12" cy="12" r="10" fill="${rind}"/><circle cx="12" cy="12" r="8.4" fill="${pith}"/><circle cx="12" cy="12" r="7.4" fill="${flesh}"/>${seg}<circle cx="12" cy="12" r="1.3" fill="${pith}"/>`
}

const wholeCitrus = (skin, dark) =>
  `<circle cx="12" cy="13.5" r="8.5" fill="${skin}"/><circle cx="9" cy="10.8" r="2.2" fill="#fff" opacity=".35"/><circle cx="15" cy="16" r=".6" fill="${dark}"/><circle cx="11" cy="17.5" r=".6" fill="${dark}"/><circle cx="16.5" cy="12" r=".6" fill="${dark}"/><path d="M12 5.2c.4-1.4 1.6-2.4 3.2-2.6" stroke="#6d4c41" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M13 4.6c1.8-1.8 4.6-2 6.6-1-1.6 2-4.4 2.4-6.6 1z" fill="#5fa04e"/>`

const peachLike = (skin, blush, crease) =>
  `<path d="M12 6.4C7.6 4.2 3.2 7.2 3.2 12.6 3.2 17.4 7 21.2 12 21.2s8.8-3.8 8.8-8.6c0-5.4-4.4-8.4-8.8-6.2z" fill="${skin}"/><ellipse cx="8.2" cy="14.4" rx="3.8" ry="4.6" fill="${blush}" opacity=".55"/><path d="M12 6.8c-1.6 3.4-1.6 9.4 0 14" stroke="${crease}" stroke-width="1.2" fill="none"/><path d="M12 6.4c.9-2.6 3.4-3.8 6.2-3.3-1 2.6-3.5 3.7-6.2 3.3z" fill="#5fa04e"/>`

const berries = (a, b, leaf) => {
  const pts = [
    [9, 10],
    [12, 9.2],
    [15, 10],
    [7.8, 13],
    [10.6, 12.6],
    [13.4, 12.6],
    [16.2, 13],
    [9.2, 15.8],
    [12, 15.6],
    [14.8, 15.8],
    [10.6, 18.4],
    [13.4, 18.4],
  ]
  return (
    `<path d="M7.5 8.6L12 5.4l4.5 3.2L12 9.8z" fill="${leaf}"/>` +
    pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="2.05" fill="${i % 3 ? a : b}"/>`).join('') +
    pts
      .slice(0, 7)
      .map(([x, y]) => `<circle cx="${x - 0.6}" cy="${y - 0.7}" r=".55" fill="#fff" opacity=".5"/>`)
      .join('')
  )
}

const leaf = (fill, vein) =>
  `<path d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16z" fill="${fill}"/><path d="M4.8 19.2L16.5 7.5M9 15h4.5M8.6 11.2v3.6M12.6 11.2h3.2M12.4 8.2v3" stroke="${vein}" stroke-width="1" stroke-linecap="round" fill="none"/>`

const ICONS = {
  lemon: slice('#f2c312', '#fff6cf', '#ffe25a'),
  orange: slice('#f08a12', '#fff0d6', '#ffad3b'),
  grapefruit: slice('#ee6f55', '#ffe9e2', '#ff8f7a'),
  bergamot: slice('#8fbf2f', '#f6f9d8', '#d7e86a'),
  lime: slice('#3f9d45', '#eef8dc', '#a6d86c'),
  mandarin: wholeCitrus('#f79a1e', '#d9790a'),
  peach: peachLike('#ffb07a', '#ff7d5c', '#ee8a5c'),
  apricot: peachLike('#ffc15e', '#ff9a3c', '#e9a03c'),
  mango: peachLike('#ffd24d', '#ff8f3a', '#e8b23a'),
  pear: `<path d="M12 5.2c-2 0-2.9 1.8-2.9 3.5 0 1.6-.6 2.6-1.8 3.8C5.9 13.9 4.9 15.4 4.9 17.3c0 2.9 3 4.5 7.1 4.5s7.1-1.6 7.1-4.5c0-1.9-1-3.4-2.4-4.8-1.2-1.2-1.8-2.2-1.8-3.8 0-1.7-.9-3.5-2.9-3.5z" fill="#c9d846"/><ellipse cx="8.8" cy="16.6" rx="1.5" ry="2.6" fill="#fff" opacity=".35"/><path d="M12 5.4V2.6" stroke="#7a5230" stroke-width="1.4" stroke-linecap="round"/><path d="M12.4 3.8c1.4-1.5 3.5-1.7 5-1.1-1 1.7-3.1 2.3-5 1.1z" fill="#5fa04e"/>`,
  apple: `<path d="M12 7.6c-1.5-1.2-3-1.5-4.5-1.2-2.9.6-4 3.3-3.7 6.3.4 4.3 3.4 8.6 6.2 8.4.8 0 1.3-.4 2-.4s1.2.4 2 .4c2.8.2 5.8-4.1 6.2-8.4.3-3-.8-5.7-3.7-6.3-1.5-.3-3 0-4.5 1.2z" fill="#e8413c"/><ellipse cx="7.6" cy="11.4" rx="1.3" ry="2.2" fill="#fff" opacity=".4"/><path d="M12 7.6c0-2 .5-3.5 1.5-4.6" stroke="#6d4c41" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M13.2 4.6c1.6-1.3 3.7-1.3 5.1-.4-1.3 1.4-3.4 1.6-5.1.4z" fill="#5fa04e"/>`,
  greenApple: `<path d="M12 7.6c-1.5-1.2-3-1.5-4.5-1.2-2.9.6-4 3.3-3.7 6.3.4 4.3 3.4 8.6 6.2 8.4.8 0 1.3-.4 2-.4s1.2.4 2 .4c2.8.2 5.8-4.1 6.2-8.4.3-3-.8-5.7-3.7-6.3-1.5-.3-3 0-4.5 1.2z" fill="#8cc63f"/><ellipse cx="7.6" cy="11.4" rx="1.3" ry="2.2" fill="#fff" opacity=".45"/><path d="M12 7.6c0-2 .5-3.5 1.5-4.6" stroke="#6d4c41" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M13.2 4.6c1.6-1.3 3.7-1.3 5.1-.4-1.3 1.4-3.4 1.6-5.1.4z" fill="#3f8a3a"/>`,
  raspberry: berries('#e8336d', '#c21d55', '#5a9e3a'),
  blackberry: berries('#4b2d63', '#2f1a42', '#5a9e3a'),
  currant: `<path d="M12 3c0 3-2.5 4.5-4 6M12 3c.5 3 2.8 5 5 5.6M12 3v7" stroke="#6b8e3a" stroke-width="1.1" fill="none" stroke-linecap="round"/><circle cx="7.4" cy="12.6" r="3.4" fill="#3d2352"/><circle cx="16.8" cy="11.8" r="3.4" fill="#4a2b63"/><circle cx="12" cy="13.6" r="3.6" fill="#55306f"/><circle cx="9.6" cy="18.2" r="3.3" fill="#3d2352"/><circle cx="14.8" cy="17.6" r="3.3" fill="#4a2b63"/><circle cx="6.4" cy="11.6" r=".9" fill="#fff" opacity=".55"/><circle cx="11" cy="12.5" r=".9" fill="#fff" opacity=".55"/><circle cx="15.8" cy="10.8" r=".9" fill="#fff" opacity=".55"/><circle cx="8.6" cy="17.2" r=".9" fill="#fff" opacity=".5"/><circle cx="13.8" cy="16.6" r=".9" fill="#fff" opacity=".5"/>`,
  cherry: `<path d="M8 15C9 9 11 5 15.5 3M16.5 15c-.5-5-.6-8.6-1-12" stroke="#6b8e3a" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M15.5 3c2.2-.8 4.4 0 5.4 1.6-2.4 1-4.4.4-5.4-1.6z" fill="#5fa04e"/><circle cx="7.6" cy="17" r="4.4" fill="#d3203a"/><circle cx="16.4" cy="17" r="4.4" fill="#b8162f"/><circle cx="6.2" cy="15.6" r="1.1" fill="#fff" opacity=".5"/><circle cx="15" cy="15.6" r="1.1" fill="#fff" opacity=".5"/>`,
  strawberry: `<path d="M12 21.4c-4.4-1.8-8-6.4-7.6-10.6.3-2.6 2.6-3.6 4.6-2.8 1.2.5 2 .6 3 .6s1.8-.1 3-.6c2-.8 4.3.2 4.6 2.8.4 4.2-3.2 8.8-7.6 10.6z" fill="#e8343a"/><path d="M6 8.6c1-1.4 2.6-1.6 3.6-.8.8-1.6 1.6-2.2 2.4-2.2s1.6.6 2.4 2.2c1-.8 2.6-.6 3.6.8-1.6 1.2-3.6 1.4-6 1.4s-4.4-.2-6-1.4z" fill="#4f9a3a"/><path d="M12 5.8V3" stroke="#4f9a3a" stroke-width="1.3" stroke-linecap="round"/><g fill="#ffe28a"><ellipse cx="8.4" cy="12.2" rx=".45" ry=".7"/><ellipse cx="12" cy="12" rx=".45" ry=".7"/><ellipse cx="15.6" cy="12.2" rx=".45" ry=".7"/><ellipse cx="10.2" cy="15" rx=".45" ry=".7"/><ellipse cx="13.8" cy="15" rx=".45" ry=".7"/><ellipse cx="12" cy="18" rx=".45" ry=".7"/><ellipse cx="7.6" cy="15.2" rx=".45" ry=".7"/><ellipse cx="16.4" cy="15.2" rx=".45" ry=".7"/></g>`,
  pineapple: `<path d="M12 8.4L9.2 2.6l2.8 2.6 2.8-2.6zM12 8.4L6.6 4.6l3 .4zM12 8.4l5.4-3.8-3 .4z" fill="#4f9a3a"/><ellipse cx="12" cy="15" rx="5.8" ry="7" fill="#f4b73a"/><path d="M7.4 11l7.8 8.4M7 15l5 5.4M9.6 8.6l6.8 7.2M16.6 11l-7.8 8.4M17 15l-5 5.4M14.4 8.6l-6.8 7.2" stroke="#d48a12" stroke-width=".9" fill="none"/>`,
  watermelon: `<path d="M2.6 9.6h18.8A9.4 9.4 0 0 1 2.6 9.6z" fill="#3e9a43" transform="rotate(-12 12 12)"/><path d="M4.2 9.6h15.6A7.8 7.8 0 0 1 4.2 9.6z" fill="#e9f5d6" transform="rotate(-12 12 12)"/><path d="M5.2 9.6h13.6A6.8 6.8 0 0 1 5.2 9.6z" fill="#f04a5a" transform="rotate(-12 12 12)"/><g fill="#2b2b2b" transform="rotate(-12 12 12)"><ellipse cx="9" cy="12" rx=".5" ry=".8"/><ellipse cx="12" cy="13.6" rx=".5" ry=".8"/><ellipse cx="15" cy="12" rx=".5" ry=".8"/><ellipse cx="10.6" cy="11" rx=".5" ry=".8"/><ellipse cx="13.6" cy="11" rx=".5" ry=".8"/></g>`,
  melon: `<path d="M2.6 9.6h18.8A9.4 9.4 0 0 1 2.6 9.6z" fill="#8fc256" transform="rotate(14 12 12)"/><path d="M4.1 9.6h15.8A7.9 7.9 0 0 1 4.1 9.6z" fill="#f4f1c4" transform="rotate(14 12 12)"/><path d="M5 9.6h14A7 7 0 0 1 5 9.6z" fill="#ffa456" transform="rotate(14 12 12)"/><path d="M8 9.6h8A4 4 0 0 1 8 9.6z" fill="#ffc98a" transform="rotate(14 12 12)"/><g fill="#fff3d6" transform="rotate(14 12 12)"><ellipse cx="9.6" cy="10.8" rx=".45" ry=".8"/><ellipse cx="12" cy="11.4" rx=".45" ry=".8"/><ellipse cx="14.4" cy="10.8" rx=".45" ry=".8"/></g>`,
  plum: `<ellipse cx="12" cy="13.6" rx="7.4" ry="8" fill="#7b3f9e"/><path d="M12 6c-1.2 3.2-1.2 11 0 15.4" stroke="#5e2a7e" stroke-width="1.1" fill="none"/><ellipse cx="8.4" cy="11.4" rx="1.3" ry="2.4" fill="#fff" opacity=".35"/><path d="M12 6c1-2.4 3.4-3.4 6-3-1 2.4-3.4 3.4-6 3z" fill="#5fa04e"/>`,
  coconut: `<circle cx="12" cy="12.6" r="9" fill="#8a5a3b"/><circle cx="12" cy="12.6" r="7" fill="#fbf6ec"/><circle cx="12" cy="12.6" r="4.6" fill="#efe6d2"/><circle cx="9.4" cy="6.8" r=".8" fill="#5c3a24"/><circle cx="12" cy="5.6" r=".8" fill="#5c3a24"/><circle cx="14.6" cy="6.8" r=".8" fill="#5c3a24"/>`,

  rose: `<path d="M12 20.6c-3-3-7-3-9-1.6 1.4-3.2 5.4-4.4 9-1.4z" fill="#4f9a3a"/><path d="M12 20.6c3-3 7-3 9-1.6-1.4-3.2-5.4-4.4-9-1.4z" fill="#3f8a3a"/><circle cx="12" cy="10.6" r="8.2" fill="#f48fb1"/><circle cx="12" cy="10.6" r="5.8" fill="#ec5a8f"/><circle cx="12" cy="10.6" r="3.2" fill="#c8216a"/><path d="M12 8.2c1.5 0 2.6 1 2.6 2.4s-1.1 2.4-2.6 2.4c-1 0-1.6-.6-1.6-1.4M5 8.2C6.6 5.4 9.4 4.4 12 4.8M19 13c-1.2 2.6-3.8 4.2-7 4" stroke="#fbd0e0" stroke-width="1" fill="none" stroke-linecap="round"/>`,
  peony: (() => {
    let s = ''
    for (let i = 0; i < 8; i++) {
      s += `<circle cx="12" cy="5.8" r="4.4" fill="#f7a8c8" transform="rotate(${i * 45} 12 12)"/>`
    }
    for (let i = 0; i < 6; i++) {
      s += `<circle cx="12" cy="8.4" r="3.4" fill="#f27fac" transform="rotate(${i * 60 + 30} 12 12)"/>`
    }
    return s + `<circle cx="12" cy="12" r="3.2" fill="#fde0ec"/><circle cx="12" cy="12" r="1.4" fill="#f27fac"/>`
  })(),
  jasmine:
    petals(5, 5, 2.8, 4.6, '#fffaf0', '#e6c86e') +
    `<circle cx="12" cy="12" r="2.3" fill="#f4c430"/><circle cx="12" cy="12" r="1" fill="#e09a12"/>`,
  orangeBlossom:
    `<path d="M17 19c1.6-2.6 4-3.2 5.6-2.4-1.4 2.4-3.6 3.2-5.6 2.4z" fill="#5fa04e"/>` +
    petals(5, 4.8, 3.4, 4.4, '#ffffff', '#f0b25a', 36) +
    `<circle cx="12" cy="12" r="2.6" fill="#ffb03a"/><g fill="#e07a0a"><circle cx="12" cy="9.2" r=".6"/><circle cx="14.6" cy="11" r=".6"/><circle cx="13.6" cy="14.2" r=".6"/><circle cx="10.4" cy="14.2" r=".6"/><circle cx="9.4" cy="11" r=".6"/></g>`,
  violet:
    petals(5, 4.6, 3.4, 4.6, '#8a5ad0', null) +
    petals(2, 4.4, 2.4, 3.6, '#6d3db8', null, -36) +
    `<circle cx="12" cy="12" r="2" fill="#ffd54a"/>`,
  flower:
    petals(6, 5, 3.2, 4.6, '#ff8a80', null) +
    `<circle cx="12" cy="12" r="3" fill="#ffd54a"/><circle cx="12" cy="12" r="1.2" fill="#f0a020"/>`,
  whiteFlower: petals(6, 5, 3.2, 4.6, '#fff6e8', '#e8b98a') + `<circle cx="12" cy="12" r="2.6" fill="#f4c430"/>`,
  magnolia: `<path d="M12 21c-1.6-4-1.8-8.8 0-15 1.8 6.2 1.6 11 0 15z" fill="#f8c6da"/><path d="M12 21c-4-1.2-7-4.8-7.4-10.6 3.6 1.6 6.2 5.4 7.4 10.6z" fill="#f09cc0"/><path d="M12 21c4-1.2 7-4.8 7.4-10.6-3.6 1.6-6.2 5.4-7.4 10.6z" fill="#e584ae"/><path d="M12 21c-.8-3.4-.9-7 0-11.4.9 4.4.8 8 0 11.4z" fill="#d9729f"/><path d="M8.6 21.4h6.8" stroke="#6b8e3a" stroke-width="1.4" stroke-linecap="round"/>`,
  iris: `<path d="M12 22v-7" stroke="#4f9a3a" stroke-width="1.4" stroke-linecap="round"/><path d="M12 13.6C9.6 9 9.8 5 12 2.4c2.2 2.6 2.4 6.6 0 11.2z" fill="#7e57c2"/><path d="M12 13c-2.6-.6-6-.4-8.4 1.6 1.4 2.6 4.6 3.6 8.4-.4z" fill="#5e35b1"/><path d="M12 13c2.6-.6 6-.4 8.4 1.6-1.4 2.6-4.6 3.6-8.4-.4z" fill="#5e35b1"/><path d="M5.6 14.4c2-.6 3.6-.6 5 0M18.4 14.4c-2-.6-3.6-.6-5 0" stroke="#ffd54a" stroke-width="1.1" stroke-linecap="round" fill="none"/>`,
  lily: `<path d="M5 22C3.8 15 5.6 9.6 9 7c-.6 5-1 10 0 15zM19 22c1.2-7-.6-12.4-4-15 .6 5 1 10 0 15z" fill="#5fa04e"/><path d="M12 22V9c0-3 2-5.4 5-6" stroke="#6b8e3a" stroke-width="1.1" fill="none" stroke-linecap="round"/><g fill="#fffdf6" stroke="#b7c98a" stroke-width=".8"><path d="M14.6 3.8c-1.8 0-2.8 1.4-2.8 3h5.6c0-1.6-1-3-2.8-3z"/><path d="M10.6 8.6c-1.8 0-2.8 1.4-2.8 3h5.6c0-1.6-1-3-2.8-3z"/><path d="M14 12.6c-1.8 0-2.8 1.4-2.8 3h5.6c0-1.6-1-3-2.8-3z"/></g>`,
  lavender: `<path d="M12 22V9" stroke="#6b8e3a" stroke-width="1.3" stroke-linecap="round"/><path d="M12 18c-2-.4-3.4-1.6-4-3.4 2 .2 3.4 1.4 4 3.4z" fill="#6b8e3a"/><g fill="#9575cd"><ellipse cx="12" cy="3.4" rx="1.4" ry="1.8"/><ellipse cx="10.4" cy="6" rx="1.6" ry="2"/><ellipse cx="13.6" cy="6" rx="1.6" ry="2"/><ellipse cx="10.2" cy="9.2" rx="1.7" ry="2.1"/><ellipse cx="13.8" cy="9.2" rx="1.7" ry="2.1"/><ellipse cx="10.4" cy="12.4" rx="1.6" ry="2"/><ellipse cx="13.6" cy="12.4" rx="1.6" ry="2"/></g><g fill="#7e57c2"><ellipse cx="12" cy="7.6" rx="1.2" ry="1.6"/><ellipse cx="12" cy="10.8" rx="1.2" ry="1.6"/></g>`,

  mint: `<path d="M12 21.6V11" stroke="#3f8a3a" stroke-width="1.3" stroke-linecap="round"/><path d="M12 13C6 13.4 3 9.6 3.4 4.4 9 4.2 12.4 7.6 12 13z" fill="#5cb85c"/><path d="M12 13c6 .4 9-3.4 8.6-8.6C15 4.2 11.6 7.6 12 13z" fill="#7fcc6e"/><path d="M11.4 12.2L5.6 6.4M12.6 12.2l5.8-5.8" stroke="#d6f0cc" stroke-width=".9" stroke-linecap="round"/>`,
  leaf: leaf('#5cae4f', '#d6f0cc'),
  darkLeaf: leaf('#3f6f2e', '#a9c99a'),
  brownLeaf: leaf('#a8743a', '#f0d6a8'),
  fern:
    `<path d="M5 21C9 15 13 9 19 3" stroke="#3f8a3a" stroke-width="1.3" fill="none" stroke-linecap="round"/><g fill="#5cae4f">` +
    [
      [7, 18.2],
      [9.4, 15],
      [11.8, 12],
      [14.2, 9],
      [16.6, 6],
    ]
      .map(([x, y], i) => {
        const s = 1 - i * 0.12
        return `<ellipse cx="${x - 2.2 * s}" cy="${y - 1.6 * s}" rx="${2.6 * s}" ry="${1.1 * s}" transform="rotate(-80 ${x - 2.2 * s} ${y - 1.6 * s})"/><ellipse cx="${x + 1.8 * s}" cy="${y + 1.8 * s}" rx="${2.6 * s}" ry="${1.1 * s}" transform="rotate(10 ${x + 1.8 * s} ${y + 1.8 * s})"/>`
      })
      .join('') +
    `</g>`,
  cedar: `<path d="M11 18h2v4h-2z" fill="#7b4a2a"/><path d="M12 2l4.6 6h-2.2l4.4 5.4h-2.4L21 19H3l4.6-5.6H5.2L9.6 8H7.4z" fill="#2f7d3a"/><path d="M12 2l4.6 6h-2.2l4.4 5.4h-2.4L21 19h-9z" fill="#256a30"/>`,
  wood: `<ellipse cx="12" cy="12" rx="9.4" ry="9.4" fill="#7b4a2a"/><circle cx="12" cy="12" r="8" fill="#d8a46c"/><circle cx="12" cy="12" r="5.8" fill="none" stroke="#b07a46" stroke-width="1"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="#b07a46" stroke-width="1"/><circle cx="12" cy="12" r="1.4" fill="#b07a46"/><path d="M12 4l.8 4" stroke="#7b4a2a" stroke-width="1" stroke-linecap="round"/>`,
  vetiver: `<path d="M12 15C11 10 8 6 4 3.6M12 15c0-4.6 1-8.6 2.4-12M12 15c1.6-3.4 4.4-6 8-7.6M12 15C10 12 7.6 10.6 5 10" stroke="#7c9a3c" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M12 15c-1 2.4-2.6 4.6-4.6 6M12 15c0 2.6-.4 4.8-1 7M12 15c1.4 2 2.4 4.2 3 6.6M12 15c2 1.4 3.6 3 4.6 5" stroke="#c9a46a" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
  vanilla:
    `<path d="M5 21.6C8.8 15 11.6 10 14 4" stroke="#4a2a12" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M8.4 21.8C11 15.6 13.4 11 17 5.6" stroke="#5e3a1c" stroke-width="2" fill="none" stroke-linecap="round"/>` +
    `<g transform="translate(5.5 -4.5) scale(.62)">` +
    petals(5, 5, 3, 4.8, '#fff3c4', '#e0c060', 18) +
    `<circle cx="12" cy="12" r="2.4" fill="#f4c430"/></g>`,
  tonka: `<ellipse cx="9" cy="12.6" rx="4" ry="8" fill="#4e342e" transform="rotate(-18 9 12.6)"/><ellipse cx="15.6" cy="11.6" rx="3.6" ry="7.4" fill="#6d4c41" transform="rotate(14 15.6 11.6)"/><path d="M8 7.4c-.6 3 .2 6.4-.4 9.4M15.2 6.4c.8 3 .2 6.2 1 9" stroke="#8d6e63" stroke-width=".9" fill="none" stroke-linecap="round"/>`,
  cinnamon: `<g transform="rotate(-30 12 12)"><rect x="3" y="7.4" width="18" height="4" rx="2" fill="#a0522d"/><rect x="3" y="12.6" width="18" height="4" rx="2" fill="#8b4513"/><ellipse cx="4.4" cy="9.4" rx="1.4" ry="2" fill="#d2915a"/><ellipse cx="4.4" cy="14.6" rx="1.4" ry="2" fill="#c47e45"/><path d="M4.4 8.4a1 1 0 1 1 0 2M4.4 13.6a1 1 0 1 1 0 2" stroke="#8b4513" stroke-width=".6" fill="none"/></g>`,
  cardamom: `<path d="M12 2.6c3.6 3 4.6 7 4.2 11-.4 4-2.2 6.8-4.2 8-2-1.2-3.8-4-4.2-8-.4-4 .6-8 4.2-11z" fill="#9ccc65"/><path d="M12 3.4v18M9.6 6.6c-.8 4-.8 8.6.6 12.6M14.4 6.6c.8 4 .8 8.6-.6 12.6" stroke="#689f38" stroke-width=".9" fill="none"/><path d="M12 2.6V1.4" stroke="#689f38" stroke-width="1.2" stroke-linecap="round"/>`,
  ginger: `<path d="M3.4 14.6c0-2.4 2-3.4 3.8-3 .4-2.4 2.4-3.4 4.4-2.6 1-2.2 3.6-2.8 5.2-1.4 2.6-.6 4.4 1.4 3.8 3.6 1.4 1.6.6 4.2-1.6 4.6-.8 2.4-3.6 3-5.2 1.6-1.8 1.6-4.8 1.4-5.8-.4-2.2.6-4.6-.4-4.6-2.4z" fill="#e3b873"/><path d="M7 12.8c1.4.8 2.6.6 3.6 0M12.8 10.2c1 1 2.4 1.2 3.6.6M14.6 15c1 .6 2 .6 3 0" stroke="#c4914a" stroke-width=".9" fill="none" stroke-linecap="round"/>`,
  pinkPepper:
    `<path d="M3 20C8 18 13 13 17 4" stroke="#7a5230" stroke-width="1.1" fill="none" stroke-linecap="round"/>` +
    [
      [8.6, 17.6, '#e85a72'],
      [11.4, 15.6, '#f27b8f'],
      [9.4, 13.6, '#d9435e'],
      [13.6, 12.6, '#e85a72'],
      [12, 10, '#f27b8f'],
      [15.6, 9.4, '#d9435e'],
      [14.4, 6.6, '#e85a72'],
      [6.2, 15.6, '#f27b8f'],
      [17.4, 6.4, '#f27b8f'],
    ]
      .map(
        ([x, y, c]) =>
          `<circle cx="${x}" cy="${y}" r="1.9" fill="${c}"/><circle cx="${x - 0.55}" cy="${y - 0.55}" r=".5" fill="#fff" opacity=".6"/>`
      )
      .join(''),
  pepper: [
    [8, 9, 3.4],
    [15, 8.4, 3.2],
    [11.4, 15, 3.6],
    [17.4, 15.6, 2.8],
    [5.8, 16, 2.6],
  ]
    .map(
      ([x, y, r]) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="#3d3d3d"/><path d="M${x - r * 0.6} ${y - r * 0.1}c${r * 0.4} ${r * 0.5} ${r * 0.8} ${r * 0.5} ${r * 1.2} 0" stroke="#5c5c5c" stroke-width=".8" fill="none"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.4}" r="${r * 0.22}" fill="#fff" opacity=".45"/>`
    )
    .join(''),
  anise: (() => {
    let s = ''
    for (let i = 0; i < 8; i++) {
      s += `<path d="M12 12L10.6 4.2Q12 1.6 13.4 4.2z" fill="${i % 2 ? '#8b4a24' : '#a0582c'}" transform="rotate(${i * 45} 12 12)"/>`
    }
    for (let i = 0; i < 8; i++) {
      s += `<ellipse cx="12" cy="6.8" rx=".8" ry="1.3" fill="#e8b878" transform="rotate(${i * 45} 12 12)"/>`
    }
    return s + `<circle cx="12" cy="12" r="1.6" fill="#6b3518"/>`
  })(),
  coffee: `<ellipse cx="12" cy="12" rx="7" ry="9.4" fill="#6f4426" transform="rotate(30 12 12)"/><path d="M8.6 5.4c2.6 2.6 0 5 1.6 7.4 1.6 2.2 4.4 2.4 5 5.4" stroke="#3e2414" stroke-width="1.4" fill="none" stroke-linecap="round"/><ellipse cx="9.6" cy="9" rx="1" ry="2" fill="#fff" opacity=".2" transform="rotate(30 9.6 9)"/>`,
  candy: `<path d="M7.2 12L2.4 8v8zM16.8 12l4.8-4v8z" fill="#f48fb1"/><circle cx="12" cy="12" r="5.6" fill="#ec407a"/><path d="M8.2 9.6c2-1.6 5.6-1.6 7.6.6M7.8 13.4c2.2 2 6.2 2 8.4-.4" stroke="#fce4ec" stroke-width="1.1" fill="none" stroke-linecap="round"/>`,
  honey: `<path d="M12 3.4c3 4.6 6.4 8 6.4 11.6a6.4 6.4 0 0 1-12.8 0C5.6 11.4 9 8 12 3.4z" fill="#f2a516"/><path d="M8.6 14.6c0 2 1.2 3.4 3 3.8" stroke="#ffd36b" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
  musk: `<path d="M11 3c.6 4.6 2.4 6.6 7 7.2-4.6.6-6.4 2.6-7 7.2-.6-4.6-2.4-6.6-7-7.2 4.6-.6 6.4-2.6 7-7.2z" fill="#b39ddb"/><path d="M18 13.6c.3 2.2 1.1 3 3.2 3.3-2.1.3-2.9 1.1-3.2 3.3-.3-2.2-1.1-3-3.2-3.3 2.1-.3 2.9-1.1 3.2-3.3z" fill="#d1c4e9"/><circle cx="17.6" cy="5.4" r="1.2" fill="#d1c4e9"/>`,
  amber: `<path d="M12 2.6l7.2 6.6L12 21.6 4.8 9.2z" fill="#f2a516"/><path d="M12 2.6l7.2 6.6H4.8z" fill="#ffc94a"/><path d="M8.6 9.2L12 2.6l3.4 6.6L12 21.6z" fill="#f7b52c"/><path d="M12 2.6l3.4 6.6h-6.8z" fill="#ffe08a"/>`,
  wave: `<circle cx="12" cy="12" r="10" fill="#d7ecfb"/><path d="M3.4 11.4c2-1.8 3.8-1.8 5.8 0s3.8 1.8 5.8 0 3.8-1.8 5.6 0" stroke="#3d93e0" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M4.6 15.6c1.8-1.6 3.4-1.6 5.2 0s3.4 1.6 5.2 0 3.2-1.6 4.6 0" stroke="#7ab8ee" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  sparkle: `<path d="M12 2.4c.7 5.3 2.3 6.9 7.6 7.6-5.3.7-6.9 2.3-7.6 7.6-.7-5.3-2.3-6.9-7.6-7.6 5.3-.7 6.9-2.3 7.6-7.6z" fill="#f4c56a"/><circle cx="18.4" cy="18" r="1.6" fill="#f4c56a"/><circle cx="5.6" cy="18.6" r="1" fill="#f4c56a"/>`,
}

// [word-start substrings, icon, priority] - longer keys first where they overlap ("апельсиновий цвіт" before "апельсин").
const NOTE_MAP = [
  [['апельсиновий цвіт', 'апельсинового цвіт', 'флердоранж', 'неролі', 'нероли', 'цвіт апельсин'], 'orangeBlossom', 2],
  [['рожевий перець', 'рожевого перц'], 'pinkPepper', 3],
  [['зелене яблук', 'зеленого яблук'], 'greenApple', 1],
  [['лимон'], 'lemon', 1],
  [['лайм'], 'lime', 1],
  [['бергамот'], 'bergamot', 1],
  [['грейпфрут'], 'grapefruit', 1],
  [['мандарин', 'клементин', 'юдзу', 'юзу', 'кумкват', 'тангерин', 'тангерін', 'танжерин'], 'mandarin', 1],
  [['апельсин', 'помаранч', 'цитрус', 'гіркий апельсин', 'петітгрейн', 'петіт-грейн', 'петитгрейн'], 'orange', 1],
  [['персик', 'нектарин'], 'peach', 1],
  [['абрикос'], 'apricot', 1],
  [['манго', 'папай', 'марак', 'гуав', 'тропіч', 'ківі', 'карамбол'], 'mango', 1],
  [['груш'], 'pear', 1],
  [['яблук', 'айв'], 'apple', 1],
  [['малин'], 'raspberry', 1],
  [['ожин', 'чорниц', 'лохин'], 'blackberry', 1],
  [['чорна смородин', 'чорної смородин', 'смородин', 'касис'], 'currant', 1],
  [['вишн', 'черешн'], 'cherry', 1],
  [['полуниц', 'суниц', 'ягід', 'ягод', 'журавлин', 'брусниц', 'глід', 'шипшин'], 'strawberry', 1],
  [['ананас'], 'pineapple', 1],
  [['кавун'], 'watermelon', 1],
  [['дин'], 'melon', 1],
  [['слив', 'чорнослив', 'інжир', 'фінік', 'лічі', 'гранат', 'виноград', 'сухофрукт'], 'plum', 1],
  [['кокос'], 'coconut', 1],
  [['фрукт'], 'apple', 1],
  [['троянд', 'роза'], 'rose', 2],
  [['півоні'], 'peony', 2],
  [['жасмин', 'жасмін', 'самбак'], 'jasmine', 2],
  [['фіалк', 'фіалок'], 'violet', 2],
  [['конвалі'], 'lily', 2],
  [['магнолі'], 'magnolia', 2],
  [['ірис', 'орріс'], 'iris', 2],
  [['лаванд', 'лавандин'], 'lavender', 2],
  [
    [
      'тубероз',
      'гарденія',
      'гарденії',
      'франжипан',
      'гліцині',
      'лілі',
      'ліле',
      'орхіде',
      'жимолост',
      'цвіт',
      'квіт',
      'фрезі',
      'гібіскус',
      'бузок',
      'бузку',
      'гвоздик',
      'мімоз',
      'геліотроп',
      'лотос',
      'іланг',
      'жовтець',
      'камелі',
      'герань',
      'герані',
      'османтус',
      'нарцис',
      'цикламен',
      'гіацинт',
      'резеда',
      'тіаре',
      'стефанотис',
      'календул',
      'безсмертник',
      'страстоцвіт',
      'дурман',
    ],
    'flower',
    2,
  ],
  [
    [
      "м'ят",
      "м'яти",
      'базилік',
      'розмарин',
      'шавлі',
      'полин',
      'чайн',
      'чай',
      'зелен',
      'трав',
      'листя',
      'галбан',
      'естрагон',
      'тархун',
      'ревін',
      'гальбанум',
      'артеміз',
      'плющ',
      'лавр',
      'вербен',
    ],
    'mint',
    3,
  ],
  [['ваніл'], 'vanilla', 3],
  [['боби тонка', 'бобів тонка', 'тонка', 'кумарин', 'мигдал', 'горіх', 'фундук', 'фісташк', 'каштан'], 'tonka', 3],
  [['кориц'], 'cinnamon', 3],
  [['кардамон'], 'cardamom', 3],
  [['імбир'], 'ginger', 3],
  [['чорний перець', 'перець', 'перц'], 'pepper', 3],
  [['шафран', 'гвоздик', 'мускатн', 'бадьян', 'аніс', 'кмин', 'коріандр', 'спеці', 'прян', 'лакрич'], 'anise', 3],
  [['кав', 'капучин', 'еспресо', 'какао', 'шоколад'], 'coffee', 3],
  [
    [
      'карамел',
      'праліне',
      'цукр',
      'цукор',
      'зефір',
      'маршмелоу',
      'нуга',
      'безе',
      'солод',
      'вершк',
      'молок',
      'кремов',
      'вафл',
      'печив',
      'ром',
      'лікер',
      'віск',
      'морозив',
      'коньяк',
    ],
    'candy',
    3,
  ],
  [['мед'], 'honey', 3],
  [['білий кедр', 'кедр', 'ялиц', 'сосн', 'кипарис', 'ялів', 'смерек', 'хвоя', 'ялин'], 'cedar', 4],
  [
    [
      'сандал',
      'дерев',
      'гваяк',
      'уд',
      'агар',
      'береза',
      'берез',
      'дуб',
      'палісандр',
      'кашмеран',
      'кашмір',
      'папірус',
      'кіпаріс',
      'махагоні',
      'гуаяк',
      'акігалавуд',
      'akigalawood',
      'бамбук',
    ],
    'wood',
    4,
  ],
  [['ветивер', 'ветівер', 'нагармот', 'очерет'], 'vetiver', 4],
  [['пачул', 'мох', 'моху', 'папорот', 'тютюн', 'тютюну'], 'darkLeaf', 4],
  [['морськ', 'морс', 'вод', 'озон', 'солон', 'сіль', 'акватич', 'дощ'], 'wave', 4],
  [['амброксан', 'ambroxan'], 'musk', 5],
  [
    [
      'амбр',
      'бурштин',
      'ладан',
      'смол',
      'бензоїн',
      'лабданум',
      'мірр',
      'опопонакс',
      'стиракс',
      'толуанськ',
      'шкір',
      'замш',
      'олібанум',
      'бальзам',
      'елемі',
      'дим',
    ],
    'amber',
    5,
  ],
  [['мускус', 'амброксан', 'ambroxan', 'альдегід', 'пудр', 'iso e super', 'молекула', 'гедіон', 'калон'], 'musk', 5],
]

const GROUP_MAP = {
  квіткові: 'flower',
  фруктові: 'apple',
  "дерев'яні": 'wood',
  східні: 'amber',
  фужерні: 'fern',
  мускусні: 'musk',
  пряні: 'anise',
  гурманські: 'vanilla',
  цитрусові: 'lemon',
  шипрові: 'darkLeaf',
  водяні: 'wave',
  солодкі: 'candy',
  зелені: 'leaf',
  шкіряні: 'amber',
}

const norm = s =>
  s
    .toLowerCase()
    .replace(/[’ʼ`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

export function parseNotes(html = '') {
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
  const out = []
  for (const tier of ['Початкові', 'Середні', 'Кінцеві']) {
    const m = text.match(new RegExp(`${tier} ноти\\s*[-–—:]\\s*([\\s\\S]*?)(?:\\n\\s*\\n|$)`))
    if (!m) {
      continue
    }
    for (const part of m[1].replace(/\n/g, ' ').split(/[/,;]/)) {
      const n = norm(part)
      if (n) {
        out.push(n)
      }
    }
  }
  return out
}

function iconForNote(note) {
  for (const [keys, icon, prio] of NOTE_MAP) {
    for (const k of keys) {
      const i = note.indexOf(k)
      if (i === 0 || (i > 0 && /[\s\-(]/.test(note[i - 1]))) {
        return { icon, prio }
      }
    }
  }
  return null
}

const LABEL_CUT = /\s*(ноти|нота|акорд)$/

export function pickIcons(product, max = 5) {
  const seen = new Set()
  const found = []
  parseNotes(product?.descriptionHtml).forEach((note, order) => {
    const hit = iconForNote(note)
    if (!hit || seen.has(hit.icon)) {
      return
    }
    seen.add(hit.icon)
    found.push({ id: hit.icon, label: note.replace(LABEL_CUT, ''), prio: hit.prio, order })
  })
  found.sort((a, b) => a.prio - b.prio || a.order - b.order)
  const res = found.slice(0, max)
  for (const g of product?.aromaGroups || []) {
    if (res.length >= 3) {
      break
    }
    const id = GROUP_MAP[norm(g)]
    if (id && !seen.has(id)) {
      seen.add(id)
      res.push({ id, label: norm(g), prio: 9, order: 99 })
    }
  }
  for (const id of ['flower', 'leaf', 'sparkle']) {
    if (res.length >= 3) {
      break
    }
    if (!seen.has(id)) {
      seen.add(id)
      res.push({ id, label: '', prio: 9, order: 99 })
    }
  }
  return res
}

export function iconSvg(id, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[id] || ICONS.flower}</svg>`
}

export const ICON_IDS = Object.keys(ICONS)
