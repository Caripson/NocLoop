// Load before the stylesheet on the site, editors and operator displays.
// This preference is independent of the vault and can hold two public values.
;(() => {
  const page = document.documentElement
  const key = 'nocloop.appearance.v1'
  function apply(value) {
    page.dataset.appearance = value === 'dark' || value === 'light' ? value : 'system'
  }
  try {
    apply(window.localStorage.getItem(key))
    page.dataset.appearanceStorage = 'enabled'
  } catch {
    apply(null)
  }
  window.addEventListener('nocloop:choose', () => {
    const value = page.dataset.appearance
    try {
      if (value === 'dark' || value === 'light') window.localStorage.setItem(key, value)
      else window.localStorage.removeItem(key)
      page.dataset.appearanceStorage = 'enabled'
    } catch {
      delete page.dataset.appearanceStorage
    }
  })
  window.addEventListener('storage', (event) => {
    if (event.key !== key && event.key !== null) return
    apply(event.newValue)
    window.dispatchEvent(new Event('nocloop:changed'))
  })
})()
