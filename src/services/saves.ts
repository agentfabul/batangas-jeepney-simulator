import type { StateStorage } from 'zustand/middleware'

const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('batangas-jeepney', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('saves')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = work(db.transaction('saves', mode).objectStore('saves'))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export const saves: StateStorage = {
  getItem: async (name) => (await run<string | undefined>('readonly', (s) => s.get(name))) ?? null,
  setItem: async (name, value) => { await run('readwrite', (s) => s.put(value, name)) },
  removeItem: async (name) => { await run('readwrite', (s) => s.delete(name)) },
}
