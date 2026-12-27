export { formatDate, useResource } from '../../resource'

export function listPath(path, filters, page) {
  const parameters = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ''))
  if (page > 1) parameters.set('page', String(page))
  return parameters.size ? `${path}?${parameters}` : path
}
