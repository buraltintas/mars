// The letter form, on the home page and on Yeşil Vadi. Letters go to Burak through
// the API on his own site, which also puts them on the Yeşil Vadi wall.
;(() => {
  'use strict'

  const LETTER_API = 'https://burak-altintas.com/api/contact'
  const TURNSTILE_KEY = location.hostname === 'mars.burak-altintas.com' ? '0x4AAAAAAGdv0D5QwMCRtfRr' : '1x00000000000000000000AA'
  const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

  const $ = (selector, root = document) => root.querySelector(selector)
  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props)
    for (const child of [].concat(children)) if (child != null) node.append(child)
    return node
  }

  function setupLetter(form) {
    const send = $('[data-send]', form)
    const status = $('[data-letter-status]', form)
    const box = $('[data-captcha]', form)
    const onWall = form.dataset.letter === 'wall'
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
          // The letter is on the Yeşil Vadi wall right away: just below the form there,
          // a link away on the home page.
          form.dispatchEvent(new CustomEvent('letter-sent', { bubbles: true, detail: { id: out.letter } }))
          if (onWall) say('Mektubun yola çıktı, duvarın en üstüne asıldı. Teşekkürler!', 'ok')
          else say('Mektubun yola çıktı. Teşekkürler!', 'ok', el('a', { href: out.letter ? `/yesil-vadi#m-${out.letter}` : '/yesil-vadi', textContent: "Yeşil Vadi'de gör" }))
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

  const form = $('[data-letter]')
  if (form) setupLetter(form)
})()
