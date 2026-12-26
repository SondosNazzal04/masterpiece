export const sessionKey = 'teamflow-student-token'

export async function api(path, token, { method = 'GET', body } = {}) {
  const response = await fetch('/api' + path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)

  if (!response.ok || !data) {
    const error = new Error(data?.message || 'TeamFlow could not reach the API. Check that Laravel is running.')
    error.status = response.status
    throw error
  }

  return data
}
