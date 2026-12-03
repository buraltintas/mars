// Yeşil Vadi: the letters to Mars from /api/letters, newest first, grouped by how old
// he was. Each letter is an airmail sheet with a stamp and a Yeşil Vadi postmark.
;(() => {
  'use strict'

  const BIRTH = '2022-05-06'
  const TZ = 'Europe/Istanbul'
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
  const SHORT_MONTHS = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA']
  // A letter sent in the last two days gets a "yeni" sticker.
  const NEW_FOR = 2 * 86_400_000

  const $ = (selector, root = document) => root.querySelector(selector)
  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props)
    for (const child of [].concat(children)) if (child != null) node.append(child)
    return node
  }
  // Only for the fixed drawings below; letter text always goes in through textContent.
  const drawing = (markup) => {
    const t = document.createElement('template')
    t.innerHTML = markup.trim()
    return t.content.firstElementChild
  }

  const localDate = (iso) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  const parts = (date) => date.split('-').map(Number)
  const yearsOn = (date) => {
    const [by, bm, bd] = parts(BIRTH)
    const [y, m, d] = parts(date)
    return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
  }
  const formatDate = (date) => {
    const [y, m, d] = parts(date)
    return `${d} ${MONTHS[m - 1]} ${y}`
  }
  // The same letter always gets the same stamp and the same tilt.
  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

  // ---------- Stamps ----------

  const CAR = `<g transform="translate(30 32) rotate(-24) scale(0.6)">
    <rect x="-23" y="-16" width="10" height="5" rx="2" fill="#14213d"/><rect x="-23" y="11" width="10" height="5" rx="2" fill="#14213d"/>
    <rect x="11" y="-15" width="10" height="5" rx="2" fill="#14213d"/><rect x="11" y="10" width="10" height="5" rx="2" fill="#14213d"/>
    <path d="M-27 -12 Q-31 -12 -31 -7 V7 Q-31 12 -27 12 L-14 14 Q-6 14.5 2 12.5 L18 11.5 Q27 11 30 5 Q32 0 30 -5 Q27 -11 18 -11.5 L2 -12.5 Q-6 -14.5 -14 -14 Z" fill="#d62839" stroke="#7a1420" stroke-width="1.5"/>
    <path d="M3 -9 L12 -7.5 Q14 0 12 7.5 L3 9 Q5 0 3 -9 Z" fill="#7fd8e6"/>
    <path d="M15 -4.5 L22 -1.5 L19 -0.5 L24.5 4 L16 1 L18.8 0 Z" fill="#f4b400"/></g>`
  const SUN = `<g stroke="#f4b400" stroke-width="2.6" stroke-linecap="round">
    <path d="M30 13v4M30 47v4M13 31h4M43 31h4M18 19l3 3M39 40l3 3M42 19l-3 3M21 40l-3 3"/></g>
    <circle cx="30" cy="31" r="9.5" fill="#f4b400"/><circle cx="27" cy="28" r="3" fill="#ffe9a8"/>`
  const LANDER = `<path d="M8 47 Q30 43 52 47" stroke="#a94e2f" stroke-width="2" fill="none"/>
    <g stroke="#14213d" stroke-width="1.2" stroke-linejoin="round">
    <path d="M24 37 L20 45 M36 37 L40 45" fill="none"/>
    <ellipse cx="14" cy="33" rx="9" ry="3.6" fill="#2353b8"/><ellipse cx="46" cy="33" rx="9" ry="3.6" fill="#2353b8"/>
    <path d="M22 33 L38 33 L36 38 L24 38 Z" fill="#d3dbe7"/>
    <path d="M34 33 V22" fill="none"/><rect x="29.5" y="18" width="9" height="5" rx="2" fill="#f4f6fb"/></g>
    <circle cx="27" cy="34.5" r="1.6" fill="#fff6cc"/>`
  const EARTH = `<g fill="#fff" opacity="0.8"><circle cx="13" cy="15" r="0.9"/><circle cx="46" cy="47" r="0.8"/><circle cx="15" cy="50" r="0.7"/></g>
    <circle cx="29" cy="32" r="12" fill="#4f8fe0"/>
    <path d="M22 25 q5 -3 8 1 q-1 4 -5 4 q-3 2 -4 -1 Z M31 35 q5 -1 6 3 q-3 5 -7 2 Z" fill="#7cc08a"/>
    <circle cx="45" cy="17" r="3.2" fill="#d6dfee"/>`
  const PLANET = `<circle cx="30" cy="33" r="13" fill="#d9542f"/>
    <ellipse cx="30" cy="21.6" rx="6" ry="2.2" fill="#f4f6fb"/>
    <circle cx="25" cy="34" r="2.4" fill="#b8432a"/><circle cx="35" cy="39" r="1.6" fill="#b8432a"/><circle cx="34" cy="29" r="1.2" fill="#b8432a"/>
    <circle cx="49" cy="17" r="1.7" fill="#6c5a4f"/><circle cx="11" cy="47" r="1.2" fill="#6c5a4f"/>`

  const STAMPS = [
    { name: 'kırmızı yarış arabası', bg: '#ffe9a8', ink: '#14213d', art: CAR },
    { name: 'güneş', bg: '#14213d', ink: '#ffe9a8', art: SUN },
    { name: 'Phoenix', bg: '#f2c79a', ink: '#14213d', art: LANDER },
    { name: 'Dünya ve Ay', bg: '#1b2a4e', ink: '#d6dfee', art: EARTH },
    { name: 'Mars gezegeni', bg: '#d6dfee', ink: '#14213d', art: PLANET },
  ]

  const stamp = (n) => {
    const s = STAMPS[n % STAMPS.length]
    return drawing(`<svg class="stamp" viewBox="0 0 60 72" role="img" aria-label="Pul: ${s.name}">
      <g mask="url(#perf)"><rect width="60" height="72" fill="#fff"/><rect x="5" y="5" width="50" height="62" rx="1.5" fill="${s.bg}"/>
      ${s.art}<text x="30" y="61" text-anchor="middle" class="stamp-word" fill="${s.ink}">MARS</text></g></svg>`)
  }

  const postmark = (date, tilt) => {
    const [y, m, d] = parts(date)
    return drawing(`<svg class="postmark" viewBox="0 0 120 72" aria-hidden="true" style="transform: rotate(${tilt}deg)">
      <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
        <path d="M2 27 q7 -5 14 0 t14 0 t14 0 t12 0"/><path d="M2 36 q7 -5 14 0 t14 0 t14 0 t12 0"/><path d="M2 45 q7 -5 14 0 t14 0 t14 0 t12 0"/>
        <circle cx="84" cy="36" r="29"/><circle cx="84" cy="36" r="17.5" stroke-width="1"/></g>
      <g fill="currentColor" class="postmark-text">
        <text font-size="7.4" letter-spacing="1.3"><textPath href="#pm-top" startOffset="50%" text-anchor="middle">YEŞİL VADİ</textPath></text>
        <text font-size="7.4" letter-spacing="1.6"><textPath href="#pm-bottom" startOffset="50%" text-anchor="middle">MARS</textPath></text>
        <text x="84" y="35" text-anchor="middle" font-size="9.5" font-weight="800">${d} ${SHORT_MONTHS[m - 1]}</text>
        <text x="84" y="45" text-anchor="middle" font-size="8.5" font-weight="700">${y}</text></g></svg>`)
  }

  // ---------- Letters ----------

  function card(letter, index, now) {
    const date = localDate(letter.sent)
    const h = hash(letter.id)
    const tilt = ((index % 2 ? 1 : -1) * (0.25 + (h % 5) / 10)).toFixed(2)
    const text = el('p', { className: 'letter-text', textContent: letter.message })
    const node = el('article', { className: 'letter-card', id: `m-${letter.id}` }, [
      el('div', { className: 'franking' }, [stamp(h), postmark(date, (h % 23) - 14)]),
      el('p', { className: 'letter-date' }, [el('time', { dateTime: date, textContent: formatDate(date) })]),
      text,
      el('p', { className: 'signature', textContent: letter.name }),
    ])
    node.style.setProperty('--tilt', `${tilt}deg`)
    if (now - Date.parse(letter.sent) < NEW_FOR) node.append(el('span', { className: 'new-sticker', textContent: 'yeni' }))
    return node
  }

  // Long letters open with a button, so the wall stays easy to scroll.
  function foldLongLetters(root) {
    for (const text of root.querySelectorAll('.letter-text')) {
      text.classList.add('folded')
      if (text.scrollHeight <= text.clientHeight + 8) {
        text.classList.remove('folded')
        continue
      }
      const more = el('button', { type: 'button', className: 'more', textContent: 'Devamını oku' })
      more.setAttribute('aria-expanded', 'false')
      more.addEventListener('click', () => {
        const open = text.classList.toggle('folded') === false
        more.textContent = open ? 'Kısalt' : 'Devamını oku'
        more.setAttribute('aria-expanded', String(open))
        if (!open) text.closest('.letter-card').scrollIntoView({ block: 'nearest' })
      })
      text.after(more)
    }
  }

  function render(letters, arrived) {
    const host = $('[data-letters]')
    const count = $('[data-letter-count]')
    host.replaceChildren()
    if (!letters.length) {
      count.textContent = 'Vadide henüz mektup yok.'
      host.append(el('p', { className: 'empty', textContent: 'İlk mektubu sen yaz. Mars büyüyünce burada ilk onu okuyacak.' }))
      return
    }
    count.textContent = `Vadide ${letters.length} mektup var.`

    const now = Date.now()
    let group = null
    let years = null
    letters.forEach((letter, i) => {
      const day = localDate(letter.sent)
      const age = day < BIRTH ? -1 : yearsOn(day)
      if (age !== years) {
        years = age
        group = el('ol', { className: 'letters' })
        const title = age < 0 ? 'Mars doğmadan önce' : age < 1 ? 'Mars bebekken' : `Mars ${age} yaşındayken`
        host.append(el('section', { className: 'letter-group' }, [el('h3', { textContent: title }), group]))
      }
      group.append(el('li', {}, card(letter, i, now)))
    })
    foldLongLetters(host)

    // The letter just sent from the form above, or reached from "Yeşil Vadi'de gör"
    // on the home page: go to it and greet it.
    const id = arrived ?? (location.hash.startsWith('#m-') ? location.hash.slice(3) : null)
    const target = id && document.getElementById(`m-${id}`)
    if (target) {
      target.classList.add('arrived')
      target.scrollIntoView({ block: 'center' })
    }
  }

  const load = (arrived) =>
    fetch('/api/letters', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => render(data.letters ?? [], arrived))
      .catch(() => {
        $('[data-letter-count]').textContent = 'Mektuplar şu an yüklenemedi. Biraz sonra sayfayı yenile.'
      })

  document.addEventListener('letter-sent', (e) => load(e.detail?.id))
  load()
})()
