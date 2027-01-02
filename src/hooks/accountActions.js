import { slugifyHandle, handleFromEmail, displayNameFromHandle, randomAvatarPreset } from '../lib/appServices.js'
import { initials } from '../lib/media.js'

export function createAccountActions({ cloud, accounts, setAccounts, finishAuth, setActivePlaylistId, showToast }) {
  function signIn({ identifier, email, password, remember }) {
    if(cloud.configured)return cloud.auth('signin',{identifier:identifier||email,password,remember})
    const typed = String(identifier ?? email ?? '').trim().toLowerCase().replace(/^@/, '')
    const cleanHandle = slugifyHandle(typed)
    if (!typed || !password) return { error: 'Enter your email or username and password.' }
    const account = Object.values(accounts).find((candidate) => (
      candidate.email?.toLowerCase() === typed || candidate.handle?.toLowerCase() === cleanHandle
    ))
    if (!account) return { error: 'No account found. Check your email or username, or create one.' }
    if (account.password !== password) return { error: 'That password does not match.' }
    finishAuth(account.id, remember)
    setActivePlaylistId(null)
    showToast(`Welcome back, ${account.name.split(' ')[0]}`)
    return {}
  }

  function signUp({ email, username, handle, password, remember }) {
    if (!password || password.length < 6) return { error: 'Use at least 6 characters for your password.' }
    if(cloud.configured)return cloud.auth('signup',{email,username,handle,password,remember})
    const typed = String(email || '').trim().toLowerCase()
    const cleanHandle = slugifyHandle(username || handle || handleFromEmail(typed))
    if (!typed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) return { error: 'Enter a valid email address.' }
    if (cleanHandle.length < 3) return { error: 'Choose a username with at least 3 characters.' }
    const taken = Object.values(accounts).some((candidate) => candidate.handle === cleanHandle)
    if (taken) return { error: 'That username is taken. Try another.' }
    if (Object.values(accounts).some((candidate) => candidate.email?.toLowerCase() === typed)) {
      return { error: 'That email is already registered. Log in instead.' }
    }
    let id = cleanHandle
    let suffix = 1
    while (accounts[id]) {
      suffix += 1
      id = `${cleanHandle}${suffix}`
    }
    const cleanName = displayNameFromHandle(cleanHandle)
    const chosen = randomAvatarPreset(id)
    const account = {
      id,
      name: cleanName,
      handle: cleanHandle,
      email: typed,
      password,
      initials: initials(cleanName),
      av1: chosen.av1,
      av2: chosen.av2,
      preset: chosen.id,
      showActivity: true,
      allowInvites: true,
      createdAt: Date.now(),
    }
    setAccounts((previous) => ({ ...previous, [id]: account }))
    finishAuth(id, remember)
    showToast(`Account created — welcome, ${cleanName.split(' ')[0]}`)
    return {}
  }

  return { signIn, signUp }
}
