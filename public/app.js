// Mars's page: his age and orbit, photos from Google Drive (through /api/album),
// the timeline of memories, the calendar, the photo viewer and the letter form.
;(() => {
  'use strict'

  const BIRTH = '2022-05-06'
  const TZ = 'Europe/Istanbul'
  // Letters go to Burak through the API on his own site.
  const LETTER_API = 'https://burak-altintas.com/api/contact'
  const TURNSTILE_KEY = location.hostname === 'mars.burak-altintas.com' ? '0x4AAAAAAGdv0D5QwMCRtfRr' : '1x00000000000000000000AA'
  const ORBIT_VERSION = '14'
  const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
  const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
  const DAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
  const ORDINALS = ['', 'birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci', 'sekizinci', 'dokuzuncu', 'onuncu', 'on birinci', 'on ikinci', 'on üçüncü', 'on dördüncü', 'on beşinci', 'on altıncı', 'on yedinci', 'on sekizinci']

  const $ = (selector, root = document) => root.querySelector(selector)
  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props)
    for (const child of [].concat(children)) if (child != null) node.append(child)
    return node
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  // Dates are "YYYY-MM-DD" strings in Türkiye time, so ages don't move with the visitor's clock.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const parts = (date) => date.split('-').map(Number)
  const dayNumber = (date) => {
    const [y, m, d] = parts(date)
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  const weekday = (date) => new Date(dayNumber(date) * 86_400_000).getUTCDay()
  const formatDate = (date) => {
    const [y, m, d] = parts(date)
    return `${d} ${MONTHS[m - 1]} ${y}`
  }
  const formatLong = (date) => `${formatDate(date)}, ${DAY_NAMES[weekday(date)]}`

  function ageOn(date) {
    const [by, bm, bd] = parts(BIRTH)
    const [y, m, d] = parts(date)
    let years = y - by
    let months = m - bm
    let days = d - bd
    if (days < 0) {
      months -= 1
      days += new Date(Date.UTC(y, m - 1, 0)).getUTCDate()
    }
    if (months < 0) {
      years -= 1
      months += 12
    }
    return { years, months, days }
  }

  function ageLabel(date) {
    const a = ageOn(date)
    if (a.years < 0) return ''
    if (a.years >= 1) return `${a.years} yaşında`
    if (a.months >= 1) return `${a.months} aylık`
    return a.days > 0 ? `${a.days} günlük` : 'Doğduğu gün'
  }

  const birthdayOf = (year) => `${year}-${BIRTH.slice(5)}`
  const imgSrc = (id, width) => `/img/${id}/${width}`

  let album = { photos: [], events: [] }
  let albumLoaded = false
  const eventsById = new Map()

  // ---------- Hero: age and the orbit ----------

  function renderHero(withOrbit) {
    const age = ageOn(today)
    const isBirthday = today.slice(5) === BIRTH.slice(5)
    const last = birthdayOf(2022 + age.years)
    const next = birthdayOf(2022 + age.years + 1)
    const progress = isBirthday ? 0 : (dayNumber(today) - dayNumber(last)) / (dayNumber(next) - dayNumber(last))
    const daysLeft = dayNumber(next) - dayNumber(today)

    $('[data-orbit-text]').textContent = isBirthday
      ? `Bugün Mars'ın doğum günü! ${age.years} yaşına girdi ve güneşin çevresindeki ${ORDINALS[age.years]} turunu tamamladı.`
      : `Mars ${age.years} yaşında. Güneşin çevresindeki ${ORDINALS[age.years + 1]} turunda, ${age.years + 1} yaşına girmesine ${daysLeft} gün var.`
    $('.born').textContent = `6 Mayıs 2022'de dünyaya geldi. Bugün ${age.years} yıl, ${age.months} ay, ${age.days} günlük.`

    if (withOrbit) showOrbit(age.years, progress)
  }

  // The 3D orbit when the browser can draw it, the flat one otherwise.
  let orbitShown = false
  function showOrbit(years, progress) {
    if (orbitShown) return
    orbitShown = true
    const host = $('[data-orbit]')
    let webgl = false
    try {
      const probe = document.createElement('canvas')
      webgl = !!(probe.getContext('webgl2') || probe.getContext('webgl'))
    } catch {}
    // The flat drawing shows at once and stands in while the 3D scene loads.
    drawOrbit(years, progress)
    if (!webgl) return
    // The version in the address makes browsers fetch the module again after a change.
    import(`/orbit3d.js?v=${ORBIT_VERSION}`)
      .then((m) => m.mountOrbit(host, { years, progress, reduceMotion, label: `Güneşin çevresinde ${years} tamamlanmış tur; Mars ${ORDINALS[years + 1]} turunda.` }))
      .then((orbit) => {
        const button = $('[data-lap]')
        if (reduceMotion) return
        button.hidden = false
        button.addEventListener('click', () => orbit.lap())
      })
      .catch(() => drawOrbit(years, progress))
  }

  // The orbit as a race track: one lap around the sun for every year, with a little
  // red race car where Mars is today and the start line where each birthday falls.
  function drawOrbit(years, progress) {
    const size = 440
    const c = size / 2
    // One lap for every year, the last five at most, so there is room for the numbers.
    const total = years + 1
    const first = Math.max(1, total - 4)
    const shown = total - first + 1
    const inner = 74
    const outer = 192
    const radius = (k) => (shown === 1 ? outer : inner + ((k - first) * (outer - inner)) / (shown - 1))
    const R = radius(total)

    const laps = []
    for (let k = first; k <= years; k++) {
      laps.push(`<circle cx="${c}" cy="${c}" r="${radius(k)}" fill="none" stroke="var(--track)" stroke-opacity="${0.3 + (0.5 * (k - first + 1)) / shown}" stroke-width="3"/>`)
    }
    // The start line as a strip of asphalt with every lap's number painted where that
    // lap crosses it; this year's number is in yellow paint.
    const strip = [`<rect x="${c - 16}" y="${c - outer - 14}" width="32" height="${outer - inner + 28}" fill="#2b3348"/>`]
    strip.push(`<rect x="${c - 16}" y="${c - outer - 14}" width="7" height="${outer - inner + 28}" fill="url(#checks)"/>`)
    strip.push(`<rect x="${c + 9}" y="${c - outer - 14}" width="7" height="${outer - inner + 28}" fill="url(#checks)"/>`)
    for (let k = first; k <= total; k++) {
      strip.push(`<text class="lap-number" x="${c}" y="${c - radius(k) + 5}" text-anchor="middle"${k > 9 ? ' textLength="17" lengthAdjust="spacingAndGlyphs"' : ''} style="fill:${k === total ? '#f4b400' : '#f4f6fb'}">${k}</text>`)
    }

    // Twelve rays round the sun, long and short in turn.
    const rays = []
    for (let i = 0; i < 12; i++) {
      const tip = c - (i % 2 ? 52 : 59)
      rays.push(`<path d="M${c - 6.5} ${c - 40} L${c - 1.4} ${tip + 1.5} Q${c} ${tip - 1} ${c + 1.4} ${tip + 1.5} L${c + 6.5} ${c - 40} Z" fill="${i % 2 ? '#ffc21a' : '#f5a300'}" transform="rotate(${i * 30} ${c} ${c})"/>`)
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Güneşin çevresinde ${years} tamamlanmış tur; Mars ${ORDINALS[total]} turunda.">
      <defs>
        <radialGradient id="sun-ball" cx="0.42" cy="0.4" r="0.65"><stop offset="0" stop-color="#ffd84d"/><stop offset="0.7" stop-color="#f7b500"/><stop offset="1" stop-color="#f08c00"/></radialGradient>
        <radialGradient id="sun-glow"><stop offset="0" stop-color="#ffd54a"/><stop offset="0.6" stop-color="var(--sun)"/><stop offset="1" stop-color="var(--sun)" stop-opacity="0"/></radialGradient>
        <pattern id="checks" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#fff"/><rect width="3.5" height="3.5" fill="var(--ink)"/><rect x="3.5" y="3.5" width="3.5" height="3.5" fill="var(--ink)"/></pattern>
      </defs>
      <circle cx="${c}" cy="${c}" r="60" fill="url(#sun-glow)" opacity="0.45"/>
      ${rays.join('')}
      <circle cx="${c}" cy="${c}" r="34" fill="url(#sun-ball)"/>
      ${laps.join('')}
      <circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="var(--mist)" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/>
      <path data-arc fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="round"/>
      ${strip.join('')}
      <g data-car>
        <ellipse cx="-1" cy="3" rx="31" ry="15" fill="var(--ink)" opacity="0.14"/>
        <rect x="-23" y="-16" width="10" height="5" rx="2" fill="var(--ink)"/>
        <rect x="-23" y="11" width="10" height="5" rx="2" fill="var(--ink)"/>
        <rect x="11" y="-15" width="10" height="5" rx="2" fill="var(--ink)"/>
        <rect x="11" y="10" width="10" height="5" rx="2" fill="var(--ink)"/>
        <path d="M-27 -12 Q-31 -12 -31 -7 V7 Q-31 12 -27 12 L-14 14 Q-6 14.5 2 12.5 L18 11.5 Q27 11 30 5 Q32 0 30 -5 Q27 -11 18 -11.5 L2 -12.5 Q-6 -14.5 -14 -14 Z" fill="var(--accent)" stroke="#7a1420" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M3 -9 L12 -7.5 Q14 0 12 7.5 L3 9 Q5 0 3 -9 Z" fill="#7fd8e6" stroke="#7a1420" stroke-width="1.2"/>
        <path d="M-21 -8 L-13 -9 Q-11.5 0 -13 9 L-21 8 Q-22.5 0 -21 -8 Z" fill="#7fd8e6" stroke="#7a1420" stroke-width="1.2"/>
        <path d="M15 -4.5 L22 -1.5 L19 -0.5 L24.5 4 L16 1 L18.8 0 Z" fill="var(--sun)"/>
        <path d="M24 -9.5 L29 -5.5 L26.5 -4 Z" fill="var(--sun)"/>
        <path d="M24 9.5 L29 5.5 L26.5 4 Z" fill="var(--sun)"/>
        <rect x="-31.5" y="-9" width="2.5" height="5" rx="1" fill="#7a1420"/>
        <rect x="-31.5" y="4" width="2.5" height="5" rx="1" fill="#7a1420"/>
      </g>
    </svg>`
    const host = $('[data-orbit]')
    host.innerHTML = svg
    const arc = $('[data-arc]', host)
    const car = $('[data-car]', host)

    const place = (p) => {
      const angle = p * Math.PI * 2
      const x = c + R * Math.sin(angle)
      const y = c - R * Math.cos(angle)
      const large = p > 0.5 ? 1 : 0
      arc.setAttribute('d', p > 0.002 ? `M ${c} ${c - R} A ${R} ${R} 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)}` : '')
      // Seen from above, the car points along the track as it drives clockwise.
      car.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${((angle * 180) / Math.PI).toFixed(1)}) scale(1.1)`)
    }

    // The one moving moment on the page: the car drives to today's spot on the lap.
    if (reduceMotion || host.dataset.drawn) return place(progress)
    host.dataset.drawn = '1'
    const start = performance.now()
    const duration = 1800
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration)
      place(progress * (1 - Math.pow(1 - t, 3)))
      if (t < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  // ---------- Photos ----------

  function tile(photo, list, index) {
    const day = photo.taken.slice(0, 10)
    const button = el('button', { type: 'button', className: 'tile', ariaLabel: `${formatDate(day)} fotoğrafını büyüt` })
    button.style.setProperty('--r', (photo.w / photo.h).toFixed(3))
    const img = el('img', {
        src: imgSrc(photo.id, 400),
        srcset: `${imgSrc(photo.id, 400)} 400w, ${imgSrc(photo.id, 800)} 800w`,
        sizes: '(max-width: 560px) 50vw, 300px',
        alt: `Mars, ${formatDate(day)}`,
        loading: 'lazy',
        decoding: 'async',
      })
    // The tile shimmers until its photo has arrived, then the photo fades in.
    const done = () => button.classList.add('loaded')
    img.addEventListener('load', done, { once: true })
    img.addEventListener('error', done, { once: true })
    button.append(img)
    if (img.complete) done()
    if (photo.video) {
      const play = el('span', { className: 'play' })
      play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
      button.append(play)
    }
    button.addEventListener('click', () => openViewer(list, index))
    return button
  }

  function renderPhotos() {
    const photos = album.photos
    const recent = $('[data-recent]')
    const all = $('[data-all]')
    const more = $('[data-show-all]')
    const count = $('[data-photo-count]')
    recent.replaceChildren()
    all.replaceChildren()

    // Grey tiles that shimmer until the album arrives, so the section never sits empty.
    if (!albumLoaded) {
      count.textContent = 'Fotoğraflar yükleniyor.'
      for (const r of [1.33, 0.75, 1.5, 1, 1.33, 0.8]) {
        const ghost = el('div', { className: 'tile skeleton' })
        ghost.setAttribute('aria-hidden', 'true')
        ghost.style.setProperty('--r', r)
        recent.append(ghost)
      }
      more.hidden = true
      return
    }

    if (!photos.length) {
      count.textContent = 'Yeni fotoğraflar eklendikçe burada görünecek.'
      recent.append(el('p', { className: 'empty', textContent: 'Fotoğraflar çok yakında burada.' }))
      more.hidden = true
      return
    }

    const videos = photos.filter((p) => p.video).length
    count.textContent = videos
      ? `${photos.length - videos} fotoğraf ve ${videos} video. En yenileri başta.`
      : `${photos.length} fotoğraf. En yenileri başta.`

    const first = photos.slice(0, 12)
    first.forEach((p, i) => recent.append(tile(p, photos, i)))

    // Every photo, grouped by how old Mars was.
    const groups = new Map()
    photos.forEach((p, i) => {
      const years = Math.max(0, ageOn(p.taken.slice(0, 10)).years)
      if (!groups.has(years)) groups.set(years, [])
      groups.get(years).push([p, i])
    })
    for (const [years, items] of groups) {
      const grid = el('div', { className: 'tiles' })
      items.forEach(([p, i]) => grid.append(tile(p, photos, i)))
      all.append(
        el('section', { className: 'age-group' }, [
          el('h3', {}, [years === 0 ? 'İlk yılı' : `${years} yaşında`, el('span', { textContent: `${items.length} fotoğraf` })]),
          grid,
        ]),
      )
    }

    more.hidden = photos.length <= first.length
    const label = () => (all.hidden ? `Tüm fotoğrafları göster (${photos.length})` : 'Son eklenenlere dön')
    more.textContent = label()
    more.onclick = () => {
      all.hidden = !all.hidden
      recent.hidden = !all.hidden
      more.textContent = label()
      if (all.hidden) $('#fotograflar').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' })
    }
  }

  const eventPhotos = (event) =>
    album.photos.filter((p) => p.event === event.id).sort((a, b) => a.taken.localeCompare(b.taken))

  // ---------- Timeline ----------

  function renderTimeline() {
    const age = ageOn(today)
    const items = [{ date: BIRTH, title: 'Mars dünyaya geldi', kind: 'birth' }]
    for (let k = 1; k <= age.years; k++) items.push({ date: birthdayOf(2022 + k), title: `${k} yaşına girdi`, kind: 'birthday', turned: k })

    for (const event of album.events) {
      // A party held a few days before or after the birthday takes the birthday's place.
      const near = items.find(
        (item) =>
          !item.event &&
          (item.date === event.date ||
            (item.kind === 'birthday' && /doğum günü|yaş/i.test(event.title) && Math.abs(dayNumber(item.date) - dayNumber(event.date)) <= 20)),
      )
      if (near) Object.assign(near, { date: event.date, title: event.title, event })
      else items.push({ date: event.date, title: event.title, kind: 'event', event })
    }
    items.sort((a, b) => a.date.localeCompare(b.date))
    requestAnimationFrame(() => timelineCar.queue?.())

    const list = $('[data-timeline]')
    list.replaceChildren(
      ...items.map((item) => {
        const body = el('div', { className: 'moment-body' }, [el('h3', { textContent: item.title })])
        if (item.event?.description) body.append(el('p', { textContent: item.event.description }))
        if (item.event?.cover) {
          const photos = eventPhotos(item.event)
          const cover = el('button', { type: 'button', className: 'moment-cover', ariaLabel: `${item.title} fotoğraflarını aç` }, [
            el('img', { src: imgSrc(item.event.cover, 800), alt: '', loading: 'lazy', decoding: 'async' }),
            el('span', { className: 'count', textContent: `${item.event.count} fotoğraf` }),
          ])
          cover.addEventListener('click', () => openViewer(photos, 0))
          body.append(cover)
        }
        return el('li', { className: `moment ${item.kind}` }, [
          el('div', { className: 'moment-date' }, [
            formatDate(item.date),
            // A party a few days early still counts as that birthday.
            el('span', { textContent: item.kind === 'birth' ? 'İlk günü' : item.turned ? `${item.turned}. yaş günü` : ageLabel(item.date) }),
          ]),
          body,
        ])
      }),
    )
  }

  // A little car drives down the timeline as the page scrolls, from his first day to today.
  function timelineCar() {
    const list = $('[data-timeline]')
    if (reduceMotion) return
    const car = el('span', { className: 'timeline-car', ariaHidden: 'true' })
    car.innerHTML =
      '<svg viewBox="-16 -32 32 64"><g transform="rotate(90)"><rect x="-23" y="-16" width="10" height="5" rx="2" fill="#14213d"/><rect x="-23" y="11" width="10" height="5" rx="2" fill="#14213d"/><rect x="11" y="-15" width="10" height="5" rx="2" fill="#14213d"/><rect x="11" y="10" width="10" height="5" rx="2" fill="#14213d"/><path d="M-27 -12 Q-31 -12 -31 -7 V7 Q-31 12 -27 12 L-14 14 Q-6 14.5 2 12.5 L18 11.5 Q27 11 30 5 Q32 0 30 -5 Q27 -11 18 -11.5 L2 -12.5 Q-6 -14.5 -14 -14 Z" fill="#d62839" stroke="#7a1420" stroke-width="1.5"/><path d="M3 -9 L12 -7.5 Q14 0 12 7.5 L3 9 Q5 0 3 -9 Z" fill="#7fd8e6"/><path d="M-21 -8 L-13 -9 Q-11.5 0 -13 9 L-21 8 Q-22.5 0 -21 -8 Z" fill="#7fd8e6"/><path d="M15 -4.5 L22 -1.5 L19 -0.5 L24.5 4 L16 1 L18.8 0 Z" fill="#f4b400"/></g></svg>'
    let queued = false
    const move = () => {
      queued = false
      if (!car.isConnected) list.append(car)
      const box = list.getBoundingClientRect()
      const travel = Math.max(0, box.height - 56)
      const p = Math.min(1, Math.max(0, (window.innerHeight * 0.55 - box.top) / box.height))
      car.style.transform = `translateY(${(p * travel).toFixed(1)}px)`
    }
    const queue = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(move)
    }
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    timelineCar.queue = queue
    queue()
  }

  // ---------- Calendar ----------

  const cal = { y: 0, m: 0 }
  const photosByDay = new Map()
  const eventsByDay = new Map()

  function indexCalendar() {
    photosByDay.clear()
    eventsByDay.clear()
    for (const p of album.photos) {
      const day = p.taken.slice(0, 10)
      if (!photosByDay.has(day)) photosByDay.set(day, [])
      photosByDay.get(day).push(p)
    }
    for (const list of photosByDay.values()) list.sort((a, b) => a.taken.localeCompare(b.taken))
    for (const e of album.events) eventsByDay.set(e.date, e)

    const start = album.photos[0]?.taken.slice(0, 7) ?? today.slice(0, 7)
    ;[cal.y, cal.m] = start.split('-').map(Number)
  }

  const monthKey = (y, m) => `${y}-${String(m).padStart(2, '0')}`

  function renderCalendar() {
    const { y, m } = cal
    const first = monthKey(...parts(BIRTH).slice(0, 2))
    const current = today.slice(0, 7)
    const key = monthKey(y, m)
    $('[data-cal-label]').textContent = `${MONTHS[m - 1]} ${y}`
    $('[data-cal-prev]').disabled = key <= first
    $('[data-cal-next]').disabled = key >= current

    // Months that have photos, newest first, for jumping straight there.
    const counts = new Map()
    for (const [day, list] of photosByDay) counts.set(day.slice(0, 7), (counts.get(day.slice(0, 7)) ?? 0) + list.length)
    const jump = $('[data-cal-jump]')
    jump.replaceChildren(
      el('option', { value: '', textContent: 'Ay seç' }),
      ...[...counts.keys()].sort().reverse().map((k) => {
        const [ky, km] = k.split('-').map(Number)
        return el('option', { value: k, textContent: `${MONTHS[km - 1]} ${ky} (${counts.get(k)})` })
      }),
    )
    jump.value = counts.has(key) ? key : ''
    jump.closest('label').hidden = counts.size === 0

    const grid = $('[data-cal-grid]')
    const cells = WEEKDAYS.map((d) => el('div', { className: 'cal-weekday', textContent: d, ariaHidden: 'true' }))
    const offset = (weekday(`${key}-01`) + 6) % 7
    for (let i = 0; i < offset; i++) cells.push(el('div', { className: 'cal-blank' }))
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
    for (let d = 1; d <= days; d++) {
      const date = `${key}-${String(d).padStart(2, '0')}`
      const photos = photosByDay.get(date) ?? []
      const event = eventsByDay.get(date)
      const birthday = date.slice(5) === BIRTH.slice(5) && date >= BIRTH
      const notes = []
      if (date === BIRTH) notes.push('Mars doğdu')
      else if (birthday) notes.push("Mars'ın doğum günü")
      if (event) notes.push(event.title)
      if (photos.length) notes.push(`${photos.length} fotoğraf`)

      const cell = el('button', {
        type: 'button',
        className: ['cal-day', photos.length && 'has-photos', birthday && 'is-birthday', event && !birthday && 'is-event', date === today && 'is-today']
          .filter(Boolean)
          .join(' '),
        disabled: !photos.length,
        ariaLabel: [formatLong(date), ...notes].join(', '),
        title: notes.join(', '),
      })
      cell.append(el('span', { className: 'num', textContent: String(d), ariaHidden: 'true' }))
      if (birthday || event) cell.append(el('span', { className: 'mark', ariaHidden: 'true' }))
      if (photos.length) {
        const cover = photos.find((p) => !p.video) ?? photos[0]
        cell.style.backgroundImage = `url("${imgSrc(cover.id, 400)}")`
        if (photos.length > 1) cell.append(el('span', { className: 'count', textContent: String(photos.length), ariaHidden: 'true' }))
        cell.addEventListener('click', () => openViewer(photos, 0))
      }
      cells.push(cell)
    }
    grid.replaceChildren(...cells)
  }

  function setupCalendar() {
    const move = (delta) => {
      let { y, m } = cal
      m += delta
      if (m < 1) [y, m] = [y - 1, 12]
      if (m > 12) [y, m] = [y + 1, 1]
      Object.assign(cal, { y, m })
      renderCalendar()
    }
    $('[data-cal-prev]').addEventListener('click', () => move(-1))
    $('[data-cal-next]').addEventListener('click', () => move(1))
    $('[data-cal-jump]').addEventListener('change', (e) => {
      if (!e.target.value) return
      ;[cal.y, cal.m] = e.target.value.split('-').map(Number)
      renderCalendar()
    })
    $('[data-calendar]').append(
      el('ul', { className: 'cal-legend' }, [
        el('li', {}, [el('i', { style: 'background: var(--sun)' }), 'Doğum günü']),
        el('li', {}, [el('i', { style: 'background: var(--accent)' }), 'Anı']),
        el('li', {}, [el('i', { style: 'border: 2px solid var(--accent)' }), 'Bugün']),
      ]),
    )
  }

  // ---------- Photo viewer ----------

  const viewer = $('[data-viewer]')
  const stage = $('[data-viewer-stage]')
  let viewing = []
  let at = 0

  function openViewer(list, index) {
    viewing = list
    at = index
    showPhoto()
    if (!viewer.open) viewer.showModal()
  }

  function showPhoto() {
    const photo = viewing[at]
    const day = photo.taken.slice(0, 10)
    const event = photo.event ? eventsById.get(photo.event) : null
    stage.replaceChildren(
      photo.video
        ? el('iframe', { src: `https://drive.google.com/file/d/${photo.id}/preview`, title: `Video, ${formatDate(day)}`, allow: 'autoplay; fullscreen' })
        : el('img', { src: imgSrc(photo.id, 1600), alt: `Mars, ${formatDate(day)}` }),
    )
    const detail = [`Mars ${ageLabel(day).toLocaleLowerCase('tr')}`, event?.title].filter(Boolean).join(', ')
    $('[data-viewer-caption]').replaceChildren(
      formatLong(day),
      el('span', { textContent: viewing.length > 1 ? `${detail} (${at + 1} / ${viewing.length})` : detail }),
    )
    const many = viewing.length > 1
    $('[data-viewer-prev]').hidden = !many
    $('[data-viewer-next]').hidden = !many
    const next = viewing[(at + 1) % viewing.length]
    if (many && !next.video) new Image().src = imgSrc(next.id, 1600)
  }

  function go(delta) {
    if (viewing.length < 2) return
    at = (at + delta + viewing.length) % viewing.length
    showPhoto()
  }

  function setupViewer() {
    $('[data-viewer-close]').addEventListener('click', () => viewer.close())
    $('[data-viewer-prev]').addEventListener('click', () => go(-1))
    $('[data-viewer-next]').addEventListener('click', () => go(1))
    viewer.addEventListener('close', () => stage.replaceChildren())
    viewer.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    })
    let startX = null
    stage.addEventListener('pointerdown', (e) => (startX = e.clientX))
    stage.addEventListener('pointerup', (e) => {
      if (startX == null) return
      const dx = e.clientX - startX
      startX = null
      if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
    })
  }

  // ---------- Letter ----------

  function setupLetter() {
    const form = $('[data-letter]')
    const send = $('[data-send]')
    const status = $('[data-letter-status]')
    const box = $('[data-captcha]')
    let token = ''
    let widget = null

    const say = (text, tone, link) => {
      status.replaceChildren(text, ...(link ? [' ', link] : []))
      status.className = tone ?? ''
    }

    const loadTurnstile = () =>
      window.turnstile
        ? Promise.resolve()
        : new Promise((resolve, reject) => {
            const script = el('script', { src: TURNSTILE_SCRIPT, async: true })
            script.onload = resolve
            script.onerror = reject
            document.head.append(script)
          })

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        loadTurnstile()
          .then(() => {
            widget = window.turnstile.render(box, {
              sitekey: TURNSTILE_KEY,
              theme: 'light',
              size: 'flexible',
              language: 'tr',
              callback: (value) => {
                token = value
                send.disabled = false
              },
              'expired-callback': () => {
                token = ''
                send.disabled = true
              },
              'error-callback': () => {
                token = ''
                send.disabled = true
              },
            })
          })
          .catch(() => say('Robot doğrulaması yüklenemedi. Sayfayı yenileyip tekrar dene.', 'bad'))
      },
      { rootMargin: '300px' },
    )
    observer.observe(form)

    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (!form.reportValidity()) return
      const data = new FormData(form)
      send.disabled = true
      send.textContent = 'Gönderiliyor…'
      say('')
      try {
        const res = await fetch(LETTER_API, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name: data.get('name'),
            email: data.get('email'),
            message: data.get('message'),
            website: data.get('website'),
            token,
            locale: 'tr',
            source: 'mars',
          }),
        })
        const out = await res.json().catch(() => ({}))
        if (out.ok) {
          form.reset()
          // The letter is on the wall of Yeşil Vadi right away.
          const wall = el('a', { href: out.letter ? `/yesil-vadi#m-${out.letter}` : '/yesil-vadi', textContent: "Yeşil Vadi'de gör" })
          say("Mektubun yola çıktı. Teşekkürler!", 'ok', wall)
        } else if (out.error === 'invalid') say('Adını ve mektubunu yaz. E-posta yazdıysan doğru olduğundan emin ol.', 'bad')
        else if (out.error === 'captcha') say('Robot doğrulaması tamamlanmadı. Kutuyu yeniden işaretleyip tekrar gönder.', 'bad')
        else if (out.error === 'rate_limited') say('Kısa sürede çok mektup geldi. Bir dakika sonra yeniden dene.', 'bad')
        else say('Mektup gönderilemedi. Biraz sonra yeniden dene.', 'bad')
      } catch {
        say('Mektup gönderilemedi. İnternet bağlantını kontrol edip yeniden dene.', 'bad')
      } finally {
        send.textContent = 'Mektubu gönder'
        token = ''
        send.disabled = true
        if (widget != null) window.turnstile.reset(widget)
      }
    })
  }

  // ---------- Start ----------

  function renderAll(withOrbit) {
    eventsById.clear()
    for (const e of album.events) eventsById.set(e.id, e)
    renderHero(withOrbit)
    renderPhotos()
    renderTimeline()
    indexCalendar()
    renderCalendar()
  }

  setupCalendar()
  setupViewer()
  setupLetter()
  timelineCar()
  renderAll(true)

  fetch('/api/album')
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((data) => {
      album = data
      albumLoaded = true
      renderAll(true)
    })
    .catch(() => {
      $('[data-recent]').replaceChildren()
      $('[data-photo-count]').textContent = 'Fotoğraflar şu an yüklenemedi. Biraz sonra sayfayı yenile.'
    })
})()
