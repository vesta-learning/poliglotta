export function levelNav(level, levels) {
  const index = levels.indexOf(level)
  const link = (target, rel, arrow) => target
    ? `<a rel="${rel}" href="../${target.toLowerCase()}/index.html?view=map"><span aria-hidden="true">${arrow}</span>${target}</a>`
    : ''
  return '<nav class="level-rails" aria-label="CEFR">' +
    link(levels[index - 1], 'prev', '‹') + link(levels[index + 1], 'next', '›') + '</nav>'
}
