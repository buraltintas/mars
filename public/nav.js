// The menu scrolls sideways on narrow screens. Mark which side has links out of view,
// and start with the current page's link in view.
;(() => {
  'use strict'
  const nav = document.querySelector('.top nav')
  if (!nav) return
  const current = nav.querySelector('[aria-current="page"]')
  if (current) nav.scrollLeft = current.offsetLeft + current.offsetWidth - nav.clientWidth + 8
  const update = () => {
    const max = nav.scrollWidth - nav.clientWidth
    nav.classList.toggle('more-before', nav.scrollLeft > 2)
    nav.classList.toggle('more-after', nav.scrollLeft < max - 2)
  }
  nav.addEventListener('scroll', update, { passive: true })
  new ResizeObserver(update).observe(nav)
  update()
})()
