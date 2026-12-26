// Each consumer has its own deadline. Only the last departure cancels I/O.
export async function sharedLookup(pool, key, budget, load) {
  if (!(budget > 0)) return null
  let job = pool.get(key)
  if (!job) {
    const controller = new AbortController()
    job = { controller, users: 0, done: false }
    pool.set(key, job)
    job.task = Promise.resolve().then(() => load(controller.signal)).finally(() => {
      job.done = true
      if (pool.get(key) === job) pool.delete(key)
    })
  }
  job.users++
  let timer
  try {
    return await Promise.race([
      job.task,
      new Promise(resolve => { timer = setTimeout(() => resolve(null), budget) }),
    ])
  } finally {
    clearTimeout(timer)
    if (--job.users === 0 && !job.done) {
      pool.delete(key)
      job.controller.abort()
    }
  }
}
