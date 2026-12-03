// Mars's site on Cloudflare Workers. Pages are static files in public/; this worker
// reads the photo albums from a Google Drive folder, serves the photos, and lists the
// letters on the Yeşil Vadi page.
//
// Drive layout: the main folder holds loose photos, and each subfolder is one memory
// on the timeline, named "YYYY-MM-DD Title" ("2023-05-06 1. yaş doğum günü") or, when
// the exact day doesn't matter, "YYYY-MM Title" ("2026-07 Yaz tatili").

interface Env {
  ASSETS: Fetcher
  LETTERS: D1Database
  DRIVE_FOLDER_ID?: string
  DRIVE_API_KEY?: string
  // "1" in .dev.vars shows generated sample photos, for working on the page locally.
  DEMO?: string
}

export interface Photo {
  id: string
  name: string
  // Local date and time the photo was taken, "YYYY-MM-DDTHH:MM".
  taken: string
  w: number
  h: number
  video?: boolean
  event?: string
}

export interface Event {
  id: string
  date: string
  title: string
  description?: string
  cover?: string
  count: number
}

export interface Album {
  photos: Photo[]
  events: Event[]
  updated: string
}

const FOLDER = 'application/vnd.google-apps.folder'
const SIZES = [400, 800, 1600]
const ALBUM_TTL = 600

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  })

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/album') {
      const album = await loadAlbum(env, ctx)
      return json(album, 200, { 'cache-control': 'public, max-age=60' })
    }
    if (url.pathname === '/api/letters') return letters(env)
    if (url.pathname === '/mektup-kaldir') return removeLetter(request, env, url)
    const img = url.pathname.match(/^\/img\/([\w-]{6,80})\/(\d{3,4})$/)
    if (img) return image(env, ctx, img[1], Number(img[2]))
    if (url.pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404)
    return env.ASSETS.fetch(request)
  },
}

// The album, kept in the edge cache for ten minutes so Drive is asked rarely.
async function loadAlbum(env: Env, ctx: ExecutionContext): Promise<Album> {
  if (env.DEMO === '1') return demoAlbum()
  if (!env.DRIVE_FOLDER_ID || !env.DRIVE_API_KEY) return { photos: [], events: [], updated: new Date().toISOString() }

  const key = new Request(`https://mars-cache.internal/album/${env.DRIVE_FOLDER_ID}`)
  const cached = await caches.default.match(key)
  if (cached) return cached.json()

  const album = await readDrive(env.DRIVE_FOLDER_ID, env.DRIVE_API_KEY)
  const res = json(album, 200, { 'cache-control': `public, max-age=${ALBUM_TTL}` })
  ctx.waitUntil(caches.default.put(key, res))
  return album
}

interface DriveFile {
  id: string
  name: string
  mimeType: string
  createdTime: string
  description?: string
  imageMediaMetadata?: { time?: string; width?: number; height?: number; rotation?: number }
  videoMediaMetadata?: { width?: number; height?: number }
}

const FIELDS =
  'nextPageToken,files(id,name,mimeType,createdTime,description,imageMediaMetadata(time,width,height,rotation),videoMediaMetadata(width,height))'

async function listFolder(folder: string, apiKey: string): Promise<DriveFile[]> {
  const files: DriveFile[] = []
  let pageToken = ''
  do {
    const params = new URLSearchParams({
      q: `'${folder}' in parents and trashed = false`,
      fields: FIELDS,
      pageSize: '1000',
      key: apiKey,
    })
    if (pageToken) params.set('pageToken', pageToken)
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`)
    if (!res.ok) throw new Error(`Drive ${res.status}: ${await res.text()}`)
    const page = (await res.json()) as { files: DriveFile[]; nextPageToken?: string }
    files.push(...page.files)
    pageToken = page.nextPageToken ?? ''
  } while (pageToken)
  return files
}

const isMedia = (f: DriveFile) => f.mimeType.startsWith('image/') || f.mimeType.startsWith('video/')

async function readDrive(root: string, apiKey: string): Promise<Album> {
  const top = await listFolder(root, apiKey)
  // The free plan allows 50 outgoing requests per visit; one goes to the main folder.
  const folders = top.filter((f) => f.mimeType === FOLDER).slice(0, 45)
  const inside = await Promise.all(folders.map((f) => listFolder(f.id, apiKey)))

  const photos: Photo[] = top.filter(isMedia).map((f) => toPhoto(f))
  const events: Event[] = []
  folders.forEach((folder, i) => {
    const named = folder.name.match(/^(\d{4}-\d{2})(-\d{2})?\s+(.+)$/)
    const day = named?.[2] ? named[1] + named[2] : undefined
    const media = inside[i].filter(isMedia)
    // A folder made ahead of time, still empty, stays off the timeline until it has photos.
    if (!media.length) return
    const eventPhotos = media.map((f) => toPhoto(f, folder.id, day ?? (named ? `${named[1]}-01` : undefined)))
    photos.push(...eventPhotos)
    // A month-only name takes the day of its first photo from that month.
    const days = eventPhotos.map((p) => p.taken.slice(0, 10)).sort()
    const date = day ?? (named ? (days.find((d) => d.startsWith(named[1])) ?? `${named[1]}-01`) : days[0])
    if (!date) return
    eventPhotos.sort((a, b) => a.taken.localeCompare(b.taken))
    events.push({
      id: folder.id,
      date,
      title: (named?.[3] ?? folder.name).trim(),
      description: folder.description?.trim() || undefined,
      cover: eventPhotos.find((p) => !p.video)?.id,
      count: eventPhotos.length,
    })
  })

  photos.sort((a, b) => b.taken.localeCompare(a.taken))
  events.sort((a, b) => a.date.localeCompare(b.date))
  return { photos, events, updated: new Date().toISOString() }
}

function toPhoto(f: DriveFile, event?: string, eventDate?: string): Photo {
  const meta = f.imageMediaMetadata ?? f.videoMediaMetadata ?? {}
  const turned = 'rotation' in meta && (meta.rotation === 1 || meta.rotation === 3)
  const w = meta.width ?? 4
  const h = meta.height ?? 3
  return {
    id: f.id,
    name: f.name,
    taken: takenAt(f, eventDate),
    w: turned ? h : w,
    h: turned ? w : h,
    video: f.mimeType.startsWith('video/') || undefined,
    event,
  }
}

// The camera's own time when the photo has it ("2023:05:06 14:22:11"); otherwise the
// event's date, and last of all the upload time in Türkiye.
function takenAt(f: DriveFile, eventDate?: string): string {
  const exif = f.imageMediaMetadata?.time?.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/)
  if (exif && exif[1] !== '0000') return `${exif[1]}-${exif[2]}-${exif[3]}T${exif[4]}:${exif[5]}`
  if (eventDate) return `${eventDate}T12:00`
  const local = new Date(Date.parse(f.createdTime) + 3 * 3600_000)
  return local.toISOString().slice(0, 16)
}

// A Drive photo at one of three widths. Only photos in the album are served, so this
// is not an open proxy for other Drive files. Drive's thumbnails are JPEGs even for
// HEIC photos from iPhones, which browsers other than Safari can't show.
async function image(env: Env, ctx: ExecutionContext, id: string, width: number): Promise<Response> {
  const size = SIZES.find((s) => s >= width) ?? SIZES[SIZES.length - 1]
  if (env.DEMO === '1') return demoImage(id, size)

  const key = new Request(`https://mars-cache.internal/img/${id}/${size}`)
  const cached = await caches.default.match(key)
  if (cached) return cached

  const album = await loadAlbum(env, ctx)
  if (!album.photos.some((p) => p.id === id)) return new Response('Not found', { status: 404 })

  const upstream = await fetch(`https://drive.google.com/thumbnail?id=${id}&sz=w${size}`, { redirect: 'follow' })
  const type = upstream.headers.get('content-type') ?? ''
  if (!upstream.ok || !type.startsWith('image/')) return new Response('Photo unavailable', { status: 502 })

  const res = new Response(upstream.body, {
    headers: { 'content-type': type, 'cache-control': 'public, max-age=2592000, immutable' },
  })
  ctx.waitUntil(caches.default.put(key, res.clone()))
  return res
}

// Letters for the Yeşil Vadi page, newest first. Only the name, the text and the time.
async function letters(env: Env): Promise<Response> {
  const { results } = await env.LETTERS.prepare(
    'SELECT id, name, message, created_at AS sent FROM letters WHERE hidden = 0 ORDER BY created_at DESC LIMIT 1000',
  ).all()
  return json({ letters: results }, 200, { 'cache-control': 'no-store' })
}

// The "remove from the wall" link in Burak's email. Opening the link only asks; the
// button posts, so a mail app that opens links to check them removes nothing.
async function removeLetter(request: Request, env: Env, url: URL): Promise<Response> {
  const form = request.method === 'POST' ? await request.formData() : null
  const id = String(form?.get('id') ?? url.searchParams.get('id') ?? '')
  const key = String(form?.get('key') ?? url.searchParams.get('key') ?? '')
  const letter = await env.LETTERS.prepare('SELECT name, message, hidden FROM letters WHERE id = ? AND remove_key = ?')
    .bind(id, key)
    .first<{ name: string; message: string; hidden: number }>()
  if (!letter) return page('Mektup bulunamadı', '<p>Bu bağlantı eski ya da eksik. Mektup silinmiş olabilir.</p>', 404)
  if (form) {
    await env.LETTERS.prepare('UPDATE letters SET hidden = 1 WHERE id = ?').bind(id).run()
    return page('Mektup kaldırıldı', `<p>${escape(letter.name)} adlı kişinin mektubu artık Yeşil Vadi'de görünmüyor.</p><p><a class="button quiet" href="/yesil-vadi">Yeşil Vadi'ye dön</a></p>`)
  }
  if (letter.hidden) return page('Mektup zaten kaldırılmış', `<p>${escape(letter.name)} adlı kişinin mektubu Yeşil Vadi'de görünmüyor.</p>`)
  const excerpt = letter.message.length > 400 ? `${letter.message.slice(0, 400)}…` : letter.message
  return page(
    'Mektubu duvardan kaldır',
    `<p>Bu mektup Yeşil Vadi'den kaldırılacak. E-postandaki kopyası durur.</p>
<blockquote>${escape(excerpt)}<footer>${escape(letter.name)}</footer></blockquote>
<form method="post"><input type="hidden" name="id" value="${escape(id)}"><input type="hidden" name="key" value="${escape(key)}">
<button class="button" type="submit">Duvardan kaldır</button> <a class="button quiet" href="/yesil-vadi">Vazgeç</a></form>`,
  )
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function page(title: string, body: string, status = 200): Response {
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${title}</title><link rel="icon" href="/favicon.ico?v=2" sizes="any">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;700&family=Baloo+2:wght@700;800&display=swap">
<link rel="stylesheet" href="/styles.css"></head><body><main class="shell remove-page"><h1>${title}</h1>${body}</main></body></html>`
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
}

// Sample photos for local work: plain coloured cards with the date on them.
function demoAlbum(): Album {
  const events: Event[] = []
  const photos: Photo[] = []
  const add = (taken: string, event?: string, landscape = true) => {
    const id = `demo-${photos.length + 1}`
    photos.push({ id, name: `${id}.jpg`, taken, w: landscape ? 4 : 3, h: landscape ? 3 : 4, event })
    return id
  }
  const samples: [string, string][] = [
    ['2023-05-06', '1. yaş doğum günü'],
    ['2024-05-06', '2. yaş doğum günü'],
    ['2025-05-04', '3. yaş doğum günü partisi'],
    ['2025-09-15', 'Örnek etkinlik'],
    ['2026-05-06', '4. yaş doğum günü'],
  ]
  samples.forEach(([date, title], i) => {
    const id = `demo-event-${i + 1}`
    const first = photos.length
    for (let n = 0; n < 4 + i; n++) add(`${date}T${String(14 + (n % 6)).padStart(2, '0')}:${String(n * 7).padStart(2, '0')}`, id, n % 3 !== 1)
    events.push({ id, date, title, cover: photos[first].id, count: photos.length - first })
  })
  for (let n = 0; n < 40; n++) {
    const d = new Date(Date.UTC(2022, 5, 1) + n * 41 * 86_400_000)
    add(`${d.toISOString().slice(0, 10)}T10:30`, undefined, n % 4 !== 0)
  }
  photos.sort((a, b) => b.taken.localeCompare(a.taken))
  return { photos, events, updated: new Date().toISOString() }
}

function demoImage(id: string, size: number): Response {
  const n = Number(id.replace(/\D/g, '')) || 1
  const hue = (n * 47) % 360
  const portrait = n % 3 === 1
  const [w, h] = portrait ? [size * 0.75, size] : [size, size * 0.75]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 55% 72%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 50% 52%)"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="52%" font-family="sans-serif" font-size="${size / 12}" fill="white" text-anchor="middle">${id}</text></svg>`
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml' } })
}
