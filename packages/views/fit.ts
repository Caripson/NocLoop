// Use the measured rows and available TV area, including the operator strip
// above the wall. Leave small touch devices free to scroll at readable sizes.
export function fitDisplay(wall: HTMLElement, paginate: (count: number) => void) {
  const patrol = wall.dataset.mode === 'patrol' && wall.dataset.view !== 'chart'
  function excess() {
    const rect = wall.getBoundingClientRect()
    const offset = document.fullscreenElement ? 0 : rect.top + scrollY
    return offset + Math.max(rect.height, wall.scrollHeight) - innerHeight
  }
  function measure() {
    if (innerWidth <= 850 || !wall.isConnected) return
    let remaining = excess()
    if (remaining <= 2) return
    if (!patrol) {
      // Tighten gaps and line sizes only when the full incident cannot fit.
      if (!wall.dataset.fit) wall.dataset.fit = 'compact'
      if (excess() > 2) wall.dataset.fit = 'dense'
      return
    }
    const rows = [...wall.querySelectorAll('.metric:not(.heading)')]
    let count = rows.length
    while (count > 1 && remaining > 2) remaining -= rows[--count].getBoundingClientRect().height
    if (count && count < rows.length) paginate(count)
  }
  function reset() {
    delete wall.dataset.fit
    measure()
  }
  reset()
  let frame = 0
  const watcher = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  })
  watcher.observe(wall)
  for (const child of wall.querySelectorAll(
    '.tables, .wall-head, .source, .caution, .incident-body, .service-detail',
  ))
    watcher.observe(child)
  window.addEventListener('resize', reset)
  return () => {
    cancelAnimationFrame(frame)
    watcher.disconnect()
    window.removeEventListener('resize', reset)
    delete wall.dataset.fit
  }
}
