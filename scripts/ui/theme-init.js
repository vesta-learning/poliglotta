(function () {
  try {
    var s = JSON.parse(localStorage.getItem('polyglotta.reading.v1') || 'null') || {}
    if (location.protocol === 'file:' && window.name.indexOf('poliglotta:') === 0) {
      var w = JSON.parse(window.name.slice(11)) || {}
      if (w.theme) s.theme = w.theme
      if (w.size) s.size = w.size
    }
    var t = s.theme
    if (!t || t === 'auto') {
      t = matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'light'
    }
    document.documentElement.dataset.theme = t === 'paper' ? 'paper' : t === 'night' ? 'night' : 'light'
    if (s.size) document.documentElement.dataset.size = s.size
    if (s.focus) document.documentElement.classList.add('quiet')
  } catch (e) {}
})()
