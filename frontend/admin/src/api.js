export async function api(path, { token, signal, method = 'GET', body } = {}) {
  const response = await fetch(`/api/admin${path}`, {
    method,
    signal,
    headers: {
      Accept: 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (response.status === 204) return null

  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const error = new Error(data?.message ?? 'TeamFlow could not reach the API. Try again.')
    error.status = response.status
    error.fields = data?.errors ?? {}
    throw error
  }

  return data
}
