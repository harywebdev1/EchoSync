// A denied storage area must not prevent cleanup of the other one.
function attempt(operation) {
  try { return operation() } catch { return null }
}

export function createAccountSession({ tab, persistent, activeKey, rememberKey }) {
  function read() {
    // Fail closed if the active identity cannot be checked.
    return attempt(() => tab().getItem(activeKey) || persistent().getItem(rememberKey) || null)
  }
  function write(id, remember = false) {
    attempt(() => tab().setItem(activeKey, id))
    if (remember) attempt(() => persistent().setItem(rememberKey, id))
    else attempt(() => persistent().removeItem(rememberKey))
  }
  function clear() {
    attempt(() => tab().removeItem(activeKey))
    attempt(() => persistent().removeItem(rememberKey))
  }
  return { read, write, clear }
}
