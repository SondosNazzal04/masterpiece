const sessionKey = 'teamflow.session.token'
const previousKeys = ['teamflow-student-token', 'teamflow.admin.token']

export function readSession() {
  return sessionStorage.getItem(sessionKey)
    ?? previousKeys.map((key) => sessionStorage.getItem(key)).find(Boolean)
    ?? null
}

export function clearSession() {
  sessionStorage.removeItem(sessionKey)
  previousKeys.forEach((key) => sessionStorage.removeItem(key))
}

export function saveSession(token) {
  clearSession()
  sessionStorage.setItem(sessionKey, token)
}
