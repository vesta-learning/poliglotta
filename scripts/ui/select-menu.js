// Desktop browsers without customizable selects. Keep native touch and keyboard pickers.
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
    for(const option of field.options){
      if(option.hidden)continue
      const item=document.createElement('button')
      item.type='button'
      item.textContent=option.label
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
      menu.append(item)
    }
    const items=[...menu.children].filter(b=>!b.disabled)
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
