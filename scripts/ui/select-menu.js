// Desktop browsers without customizable selects. Keep native touch and keyboard pickers.
const SELECT_OPTION_ICONS = {
  layers: [['polygon', { points: '12 2 2 7 12 12 22 7 12 2' }], ['polyline', { points: '2 17 12 22 22 17' }], ['polyline', { points: '2 12 12 17 22 12' }]],
  flag: [['path', { d: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z' }], ['line', { x1: '4', y1: '22', x2: '4', y2: '15' }]],
  high: [['path', { d: 'M12 3l1.9 5.8h6.1l-4.9 3.6 1.9 5.8-5-3.6-5 3.6 1.9-5.8-4.9-3.6h6.1z' }]],
  medium: [['circle', { cx: '12', cy: '12', r: '5' }]],
  low: [['line', { x1: '5', y1: '12', x2: '19', y2: '12' }]],
  globe: [['circle', { cx: '12', cy: '12', r: '10' }], ['line', { x1: '2', y1: '12', x2: '22', y2: '12' }], ['path', { d: 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' }]],
  book: [['path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' }], ['path', { d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' }]],
  shield: [['path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' }]],
  code: [['polyline', { points: '16 18 22 12 16 6' }], ['polyline', { points: '8 6 2 12 8 18' }]],
  database: [['ellipse', { cx: '12', cy: '5', rx: '9', ry: '3' }], ['path', { d: 'M21 12c0 1.66-4 3-9 3s-9-1.34-9-3' }], ['path', { d: 'M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5' }]],
  headphones: [['path', { d: 'M3 18v-6a9 9 0 0 1 18 0v6' }], ['path', { d: 'M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z' }]],
  check: [['polyline', { points: '20 6 9 17 4 12' }]],
  sliders: [['line', { x1: '4', y1: '21', x2: '4', y2: '14' }], ['line', { x1: '4', y1: '10', x2: '4', y2: '3' }], ['line', { x1: '12', y1: '21', x2: '12', y2: '12' }], ['line', { x1: '12', y1: '8', x2: '12', y2: '3' }], ['line', { x1: '20', y1: '21', x2: '20', y2: '16' }], ['line', { x1: '20', y1: '12', x2: '20', y2: '3' }]],
  tag: [['path', { d: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z' }], ['line', { x1: '7', y1: '7', x2: '7.01', y2: '7' }]],
  zap: [['polygon', { points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2' }]],
  lock: [['rect', { x: '3', y: '11', width: '18', height: '11', rx: '2', ry: '2' }], ['path', { d: 'M7 11V7a5 5 0 0 1 10 0v4' }]],
  users: [['path', { d: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2' }], ['circle', { cx: '9', cy: '7', r: '4' }]],
  file: [['path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }], ['polyline', { points: '14 2 14 8 20 8' }]],
  compass: [['circle', { cx: '12', cy: '12', r: '10' }], ['polygon', { points: '16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76' }]],
  award: [['circle', { cx: '12', cy: '8', r: '7' }], ['polyline', { points: '8.21 13.89 7 23 12 20 17 23 15.79 13.88' }]],
  layout: [['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2', ry: '2' }], ['line', { x1: '3', y1: '9', x2: '21', y2: '9' }], ['line', { x1: '9', y1: '21', x2: '9', y2: '9' }]],
  volume: [['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }], ['path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' }]],
  eye: [['path', { d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' }], ['circle', { cx: '12', cy: '12', r: '3' }]],
}
function makeOptionIcon(name) {
  const shapes = SELECT_OPTION_ICONS[name]
  if (!shapes) return null
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '15')
  svg.setAttribute('height', '15')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.9')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'select-option-icon')
  svg.style.flexShrink = '0'
  svg.style.opacity = '0.82'
  for (const [tag, attrs] of shapes) {
    const node = document.createElementNS(ns, tag)
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
    svg.append(node)
  }
  return svg
}
if (!CSS.supports('appearance:base-select') && 'showPopover' in HTMLElement.prototype) {
  document.addEventListener('mousedown', event => {
    const field = event.target
    if (event.button || !matchMedia('(pointer:fine)').matches ||
        !(field instanceof HTMLSelectElement) || field.disabled || field.multiple ||
        field.size > 1 || !field.options.length) return
    event.preventDefault()
    field.focus()
    const menu = document.createElement('div')
    menu.className = 'language-options select-menu'
    menu.popover = 'manual'
    menu.setAttribute('role','listbox')
    menu.setAttribute('aria-label',field.getAttribute('aria-label') || field.name)
    const box = field.getBoundingClientRect()
    const width = Math.min(innerWidth-16,Math.max(box.width,200))
    const above = innerHeight-box.bottom < 260 && box.top > innerHeight-box.bottom
    menu.style.width = width+'px'
    menu.style.left = Math.max(8,Math.min(box.left,innerWidth-width-8))+'px'
    menu.style[above?'bottom':'top'] = (above?innerHeight-box.top+4:box.bottom+4)+'px'
    menu.style.maxHeight = Math.min(350,(above?box.top:innerHeight-box.bottom)-12)+'px'
    function makeMenuItem(option) {
      const item=document.createElement('button')
      item.type='button'
      const iconName=option.dataset?.icon
      const icon=iconName?makeOptionIcon(iconName):null
      if(icon){
        item.className='select-menu-option-with-icon'
        item.style.display='flex'
        item.style.alignItems='center'
        item.style.gap='0.45rem'
        const lbl=document.createElement('span')
        lbl.textContent=option.label
        item.append(icon,lbl)
      }else{
        item.textContent=option.label
      }
      item.disabled=option.matches(':disabled')
      item.setAttribute('role','option')
      item.setAttribute('aria-selected',String(option.selected))
      if(option.selected)item.setAttribute('aria-current','true')
      item.onclick=()=>{
        menu.hidePopover()
        field.focus()
        if(option.selected)return
        field.selectedIndex=option.index
        for(const name of ['input','change'])field.dispatchEvent(new Event(name,{bubbles:true}))
      }
      return item
    }
    let pinnedCodes = []
    try {
      const sess = JSON.parse(localStorage.getItem('polyglotta.session.v1') || 'null')
      const langs = sess && sess.user && sess.user.languages
      if (langs) {
        if (field.id === 'ui' && Array.isArray(langs.known)) pinnedCodes = langs.known
        else if (field.classList.contains('course-switcher-select') && Array.isArray(langs.studying)) pinnedCodes = langs.studying
      }
    } catch {}
    if (pinnedCodes.length) {
      const pinnedOpts = pinnedCodes
        .map(code => [...field.options].find(o => !o.hidden && (o.value === code || o.value.toLowerCase() === String(code).toLowerCase())))
        .filter(Boolean)
      if (pinnedOpts.length) {
        for (const opt of pinnedOpts) menu.append(makeMenuItem(opt))
        const sep = document.createElement('hr')
        sep.className = 'select-menu-sep'
        menu.append(sep)
      }
    }
    for(const option of field.options){
      if(option.hidden)continue
      menu.append(makeMenuItem(option))
    }
    const items=[...menu.querySelectorAll('button')].filter(b=>!b.disabled)
    menu.onkeydown=e=>{
      const i=items.indexOf(e.target)
      const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key]
      if(next!==undefined){e.preventDefault();items[next]?.focus()}
      if(e.key==='Escape'||e.key==='Tab'){menu.hidePopover();field.focus()}
    }
    const close=e=>{if(!menu.contains(e.target))menu.hidePopover()}
    const listeners=new AbortController()
    document.addEventListener('pointerdown', close, {capture:true,signal:listeners.signal})
    for(const name of ['scroll','resize'])window.addEventListener(name,close,{capture:true,signal:listeners.signal})
    menu.ontoggle=e=>{
      if(e.newState==='closed'){listeners.abort();menu.remove()}
    }
    ;(field.closest('dialog')||document.body).append(menu)
    menu.showPopover()
    ;(menu.querySelector('[aria-selected=true]')||items[0])?.focus({preventScroll:true})
    document.activeElement?.scrollIntoView({block:'nearest'})
  })
}
