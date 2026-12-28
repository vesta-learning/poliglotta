export interface FooterLink {
  href: string
  icon?: string
  label?: string
  labelHtml?: string
  external?: boolean
}

export function buildSiteFooterLinks(rootPrefix?: string, opts?: {
  includeDownloads?: boolean
  downloadsHref?: string
  downloadsLabelHtml?: string
  downloadsExternal?: boolean
  includeCredit?: boolean
  avatarSrc?: string
}): FooterLink[]

export function renderFooterHtml(options: {
  links?: FooterLink[]
  actionsHtml?: string
  extraClass?: string
  rootPrefix?: string
  avatarSrc?: string
}): string

export function escapeHtml(value: unknown): string
export const ICONS: Record<string, string>
export const SHARED_UI_CSS_FILES: string[]
