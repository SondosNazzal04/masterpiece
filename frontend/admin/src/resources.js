import { useEffect, useState } from 'react'

export function useResource(request, path, revision = 0) {
  const [result, setResult] = useState(null)
  const [retry, setRetry] = useState(0)
  const key = JSON.stringify([path, revision, retry])

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()

    request(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data }) })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, error }) })

    return () => controller.abort()
  }, [request, path, key])

  return {
    data: result?.key === key ? result.data : undefined,
    error: result?.key === key ? result.error : undefined,
    reload: () => setRetry((value) => value + 1),
  }
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export function listPath(path, filters, page) {
  const parameters = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ''))
  if (page > 1) parameters.set('page', String(page))
  return parameters.size ? `${path}?${parameters}` : path
}
