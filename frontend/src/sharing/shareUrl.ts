/// <reference types="vite/client" />
// Build links from an origin, never from the current tab's path, query or fragment.
export function shareLink(origin: string, id?: string) {
  const base = new URL(origin)
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password)
    throw new Error('分享地址无效')
  if (id !== undefined && !/^[\w-]+$/.test(id)) throw new Error('报告编号无效')
  return new URL(id ? '/report/' + id : '/?demo=1', base.origin).href
}
// Poster invitations lead to the viewer's own report, without the author's id or query.
export function reportEntry(origin: string) {
  return new URL('/', shareLink(origin)).href
}
export function shareOrigins() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  const networks = local
    ? Array.from(
        document.querySelectorAll<HTMLMetaElement>('meta[name="waterprint-dev-url"]'),
        (m) => new URL(m.content).origin,
      )
    : []
  const preset = import.meta.env.VITE_PUBLIC_URL?.trim()
  return preset ? [preset] : networks.length ? [...new Set(networks)] : [location.origin]
}
export function networkScope(origin: string) {
  const host = new URL(origin).hostname
  if (['localhost', '[::1]', '0.0.0.0'].includes(host) || /^127\./.test(host))
    return '本机预览，手机无法打开此地址。'
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return '手机和电脑需连接同一局域网。'
  return ''
}
