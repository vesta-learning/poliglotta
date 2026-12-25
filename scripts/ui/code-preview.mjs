export const copyIcon = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><g><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/></g><path class="copy-check" d="m4 12 5 5L20 6"/></svg>'
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function codePreview(source, language) {
  const pattern = language === 'json'
    ? /"(?:\\.|[^"\\])*"|-?\b\d+(?:\.\d+)?\b|\b(?:true|false|null)\b/g
    : /\b(?:SELECT|COUNT|AS|FROM|GROUP|BY|ORDER|WHERE|LIMIT|JOIN|ON)\b|\b\d+\b/gi
  let cursor=0, html=''
  for(const match of source.matchAll(pattern)){
    const end=match.index+match[0].length
    const kind=language==='sql'||/^\s*:/.test(source.slice(end))?'key':match[0][0]==='"'?'string':'literal'
    html+=escape(source.slice(cursor,match.index))+'<span class="code-'+kind+'">'+escape(match[0])+'</span>'
    cursor=end
  }
  return '<div class="code-copy-wrap"><button type="button" class="code-copy-btn" data-copy-code aria-label="Copy code">' + copyIcon + '</button><pre class="code-preview"><code>'+html+escape(source.slice(cursor))+'</code></pre></div>'
}
