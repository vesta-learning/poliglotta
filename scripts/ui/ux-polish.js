// Shared Poliglotta custom form validation popovers and integrated tooltips.
// Zero exports so it runs identically in inline <script> tags, ES module bundles, and Vitest.
// Pure DOM APIs only (never injects HTML strings).
;(function () {
  if (typeof Map.groupBy !== 'function') {
    Object.defineProperty(Map, 'groupBy', {
      value: function (iterable, keyFn) {
        var map = new Map()
        var index = 0
        for (var item of iterable) {
          var key = keyFn(item, index++)
          var bucket = map.get(key)
          if (bucket) bucket.push(item)
          else map.set(key, [item])
        }
        return map
      },
      configurable: true,
      writable: true,
    })
  }
  if (typeof Array.prototype.toSorted !== 'function') {
    Object.defineProperty(Array.prototype, 'toSorted', {
      value: function (compareFn) {
        return Array.from(this).sort(compareFn)
      },
      configurable: true,
      writable: true,
    })
  }

  function isItalian(doc) {
    var lang = ''
    try {
      lang = (doc.documentElement.lang || '').toLowerCase()
    } catch (e) {}
    if (!lang) {
      try {
        lang = (localStorage.getItem('polyglotta.ui') || '').toLowerCase()
      } catch (e) {}
    }
    return lang.indexOf('it') === 0
  }

  function getValidationMessage(el, doc) {
    var v = el.validity
    var it = isItalian(doc)
    if (!v) return el.validationMessage || (it ? 'Controlla questo campo.' : 'Please check this field.')
    if (v.customError && el.validationMessage) return el.validationMessage
    if (v.valueMissing) {
      var tag = (el.tagName || '').toLowerCase()
      var type = (el.type || '').toLowerCase()
      if (type === 'checkbox' || type === 'radio') {
        return it ? 'Seleziona questa opzione per continuare.' : 'Please select this option to continue.'
      }
      if (tag === 'select') {
        return it ? 'Scegli un’opzione dall’elenco.' : 'Please choose an option from the list.'
      }
      return it ? 'Compila questo campo.' : 'Please fill out this field.'
    }
    if (v.typeMismatch) {
      var inputType = (el.type || '').toLowerCase()
      if (inputType === 'email') {
        return it ? 'Inserisci un indirizzo email valido.' : 'Please enter a valid email address.'
      }
      if (inputType === 'url') {
        return it ? 'Inserisci un URL valido.' : 'Please enter a valid URL.'
      }
      return it ? 'Il formato inserito non è valido.' : 'Please enter a valid value.'
    }
    if (v.tooShort && el.minLength > 0) {
      return it
        ? 'Inserisci almeno ' + el.minLength + ' caratteri.'
        : 'Please use at least ' + el.minLength + ' characters.'
    }
    if (v.tooLong && el.maxLength >= 0) {
      return it
        ? 'Massimo ' + el.maxLength + ' caratteri.'
        : 'Please use no more than ' + el.maxLength + ' characters.'
    }
    if (v.patternMismatch) {
      return it ? 'Rispetta il formato richiesto.' : 'Please match the requested format.'
    }
    if (v.rangeUnderflow && el.min !== '') {
      return it
        ? 'Inserisci un valore pari o superiore a ' + el.min + '.'
        : 'Value must be at least ' + el.min + '.'
    }
    if (v.rangeOverflow && el.max !== '') {
      return it
        ? 'Inserisci un valore pari o inferiore a ' + el.max + '.'
        : 'Value must be at most ' + el.max + '.'
    }
    if (v.stepMismatch) {
      return it ? 'Inserisci un valore valido.' : 'Please enter a valid value.'
    }
    return el.validationMessage || (it ? 'Controlla questo campo.' : 'Please check this field.')
  }

  function clampPosition(win, doc, tip, anchorRect, preferAbove) {
    var margin = 8
    var gap = 8
    var vw = win.innerWidth || doc.documentElement.clientWidth || 1024
    var vh = win.innerHeight || doc.documentElement.clientHeight || 768
    var tipRect = tip.getBoundingClientRect()
    var w = tipRect.width || 160
    var h = tipRect.height || 32

    var left = anchorRect.left + anchorRect.width / 2 - w / 2
    if (left < margin) left = margin
    if (left + w > vw - margin) left = Math.max(margin, vw - margin - w)

    var placeAbove = preferAbove
    var topAbove = anchorRect.top - h - gap
    var topBelow = anchorRect.bottom + gap
    if (placeAbove && topAbove < margin && topBelow + h <= vh - margin) {
      placeAbove = false
    } else if (!placeAbove && topBelow + h > vh - margin && topAbove >= margin) {
      placeAbove = true
    }

    var top = placeAbove ? Math.max(margin, topAbove) : Math.min(Math.max(margin, vh - margin - h), topBelow)
    tip.style.left = Math.round(left) + 'px'
    tip.style.top = Math.round(top) + 'px'
    tip.dataset.placement = placeAbove ? 'top' : 'bottom'
  }

  function install(win, doc) {
    if (!win || !doc || win.__pgUxPolishInstalled) return
    win.__pgUxPolishInstalled = true

    var touchOnly = false
    try {
      touchOnly = !!(win.matchMedia && win.matchMedia('(hover: none) and (pointer: coarse)').matches)
    } catch (e) {}

    // --- Custom form validation popovers ---
    var activeValTip = null
    var activeInvalidField = null
    var invalidQueue = []
    var invalidFlushScheduled = false

    function hideValidationTip(clearMark) {
      if (activeValTip && activeValTip.parentNode) {
        activeValTip.parentNode.removeChild(activeValTip)
      }
      activeValTip = null
      if (clearMark && activeInvalidField) {
        activeInvalidField.classList.remove('pg-field-invalid')
        if (activeInvalidField.getAttribute('aria-invalid') === 'true' && activeInvalidField.dataset.pgSetAriaInvalid === '1') {
          activeInvalidField.removeAttribute('aria-invalid')
          delete activeInvalidField.dataset.pgSetAriaInvalid
        }
        activeInvalidField = null
      }
    }

    function showValidationTip(field, msg) {
      hideValidationTip(true)
      activeInvalidField = field
      field.classList.add('pg-field-invalid')
      if (!field.hasAttribute('aria-invalid')) {
        field.setAttribute('aria-invalid', 'true')
        field.dataset.pgSetAriaInvalid = '1'
      }
      var tip = doc.createElement('div')
      tip.className = 'pg-validation-tip'
      tip.setAttribute('role', 'alert')
      tip.setAttribute('aria-live', 'polite')
      tip.textContent = msg
      doc.body.appendChild(tip)
      var rect = field.getBoundingClientRect ? field.getBoundingClientRect() : { top: 40, bottom: 72, left: 40, width: 200 }
      clampPosition(win, doc, tip, rect, false)
      activeValTip = tip
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function () {
          if (activeValTip === tip) tip.classList.add('is-visible')
        })
      } else {
        tip.classList.add('is-visible')
      }
    }

    doc.addEventListener('invalid', function (e) {
      var target = e.target
      if (!target || target.nodeType !== 1 || target.disabled) return
      e.preventDefault()
      target.classList.add('pg-field-invalid')
      if (!target.hasAttribute('aria-invalid')) {
        target.setAttribute('aria-invalid', 'true')
        target.dataset.pgSetAriaInvalid = '1'
      }
      invalidQueue.push(target)
      if (!invalidFlushScheduled) {
        invalidFlushScheduled = true
        var flush = function () {
          invalidFlushScheduled = false
          var first = invalidQueue[0]
          invalidQueue = []
          if (!first || !first.isConnected) return
          try { first.focus({ preventScroll: false }) } catch (err) {}
          showValidationTip(first, getValidationMessage(first, doc))
        }
        if (typeof queueMicrotask === 'function') queueMicrotask(flush)
        else Promise.resolve().then(flush)
      }
    }, true)

    function clearFieldValidity(e) {
      var target = e.target
      if (!target || target.nodeType !== 1) return
      if (target.classList && target.classList.contains('pg-field-invalid')) {
        target.classList.remove('pg-field-invalid')
        if (target.dataset && target.dataset.pgSetAriaInvalid === '1') {
          target.removeAttribute('aria-invalid')
          delete target.dataset.pgSetAriaInvalid
        }
      }
      if (target === activeInvalidField) {
        hideValidationTip(false)
        activeInvalidField = null
      }
    }

    doc.addEventListener('input', clearFieldValidity, true)
    doc.addEventListener('change', clearFieldValidity, true)
    doc.addEventListener('reset', function () { hideValidationTip(true) }, true)
    doc.addEventListener('pointerdown', function (e) {
      if (activeValTip && e.target !== activeInvalidField && !activeValTip.contains(e.target)) {
        hideValidationTip(false)
      }
      hideTooltip()
    }, true)

    // --- Custom integrated tooltips ---
    var activeTooltip = null
    var tooltipTarget = null
    var tooltipTimer = null

    function hideTooltip() {
      if (tooltipTimer) {
        clearTimeout(tooltipTimer)
        tooltipTimer = null
      }
      if (activeTooltip && activeTooltip.parentNode) {
        activeTooltip.parentNode.removeChild(activeTooltip)
      }
      activeTooltip = null
      tooltipTarget = null
    }

    function promoteTitle(node) {
      if (!node || !node.closest) return null
      var host = node.closest('[title], [data-pg-tip]')
      if (!host) return null
      var titleVal = host.getAttribute('title')
      if (titleVal && titleVal.trim()) {
        host.setAttribute('data-pg-tip', titleVal.trim())
        host.removeAttribute('title')
        if (!host.getAttribute('aria-label') && !(host.textContent || '').trim()) {
          host.setAttribute('aria-label', titleVal.trim())
        }
      }
      var text = host.getAttribute('data-pg-tip')
      if (!text || !text.trim()) return null
      return { host: host, text: text.trim() }
    }

    function showTooltip(host, text) {
      hideTooltip()
      tooltipTarget = host
      var tip = doc.createElement('div')
      tip.className = 'pg-tooltip'
      tip.setAttribute('role', 'tooltip')
      tip.textContent = text
      doc.body.appendChild(tip)
      var rect = host.getBoundingClientRect ? host.getBoundingClientRect() : { top: 40, bottom: 72, left: 40, width: 80 }
      clampPosition(win, doc, tip, rect, true)
      activeTooltip = tip
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function () {
          if (activeTooltip === tip) tip.classList.add('is-visible')
        })
      } else {
        tip.classList.add('is-visible')
      }
    }

    if (!touchOnly) {
      doc.addEventListener('pointerover', function (e) {
        var found = promoteTitle(e.target)
        if (!found) return
        if (tooltipTarget === found.host && activeTooltip) return
        if (tooltipTimer) {
          clearTimeout(tooltipTimer)
          tooltipTimer = null
        }
        var delay = typeof win.__pgTipDelay === 'number' ? win.__pgTipDelay : 90
        if (delay <= 0) {
          showTooltip(found.host, found.text)
        } else {
          tooltipTimer = setTimeout(function () {
            tooltipTimer = null
            if (found.host.isConnected) showTooltip(found.host, found.text)
          }, delay)
        }
      }, true)

      doc.addEventListener('pointerout', function (e) {
        if (!tooltipTarget && !tooltipTimer) return
        var related = e.relatedTarget
        if (tooltipTarget && related && tooltipTarget.contains && tooltipTarget.contains(related)) return
        if (e.target && tooltipTarget && tooltipTarget.contains(e.target)) {
          hideTooltip()
        } else if (!tooltipTarget) {
          hideTooltip()
        }
      }, true)
    }

    doc.addEventListener('focusin', function (e) {
      var found = promoteTitle(e.target)
      if (!found) return
      var isKeyboardFocus = true
      try {
        if (typeof found.host.matches === 'function') {
          isKeyboardFocus = found.host.matches(':focus-visible')
        }
      } catch (err) {
        isKeyboardFocus = true
      }
      if (!isKeyboardFocus) return
      showTooltip(found.host, found.text)
    }, true)

    doc.addEventListener('focusout', function () {
      hideTooltip()
    }, true)

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        hideTooltip()
        hideValidationTip(false)
      }
    }, true)

    win.addEventListener('scroll', function () {
      hideTooltip()
      hideValidationTip(false)
    }, true)

    win.addEventListener('resize', function () {
      hideTooltip()
      hideValidationTip(false)
    })
  }

  globalThis.poliglottaInstallUxPolish = install
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    install(window, document)
  }
})()
