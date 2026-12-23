export const pilcrow = 'M23 3v1.6h-2.6v19.8q0 1.6 2.6 1.6v1H15v-1q2.6 0 2.6-1.6V4.6H14v19.8q0 1.6 2.4 1.6v1H8v-1q3 0 3-1.6v-6.1C5 18.3 1 15.6 1 10.7 1 6 5 3 11 3ZM11 4.6C7 4.6 5.2 7 5.2 10.7S7 16.8 11 16.8Z'
// Shared Poliglotta custom SVG brand wordmark: orange reversed-P pilcrow replacing "P".
export const LOGO_SVG =
  '<svg class="logo-p" viewBox="0 0 24 30" width="24" height="30" fill="currentColor" aria-hidden="true" focusable="false">' +
  '<path fill-rule="evenodd" d="'+pilcrow+'"/>' +
  '</svg>'

export const LOGO_INNER =
  LOGO_SVG + '<span class="sr-only">Poliglotta</span><span class="logo-rest" aria-hidden="true">oliglotta</span>'
