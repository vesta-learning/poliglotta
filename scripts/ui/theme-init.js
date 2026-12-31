(function () {
  try {
    var s = JSON.parse(localStorage.getItem('polyglotta.reading.v1') || 'null') || {}
    if (location.protocol === 'file:' && window.name.indexOf('poliglotta:') === 0) {
      var w = JSON.parse(window.name.slice(11)) || {}
      if (w.size) s.size = w.size
    }
    document.documentElement.dataset.theme = 'night'
    if (s.size) document.documentElement.dataset.size = s.size
    if (s.focus) document.documentElement.classList.add('quiet')
    if (s.lineSpacing) document.documentElement.dataset.readingLine = 'wide'
    if (s.letterSpacing) document.documentElement.dataset.readingLetter = 'wide'
    if (s.legibleFont) document.documentElement.dataset.readingFont = 'sans'
  } catch (e) {}
})()
