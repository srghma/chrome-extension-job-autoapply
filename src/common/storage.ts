/**
 * Storage helpers split into get and set as requested.
 */

export async function storageGet<T>(key: string, defaultValue: T): Promise<T> {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    const data = await chrome.storage.local.get(key);
    return (data[key] ?? defaultValue) as T;
  }
  const local = localStorage.getItem(key);
  return local ? JSON.parse(local) : defaultValue;
}

export async function storageSet(key: string, value: unknown): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    await chrome.storage.local.set({ [key]: value });
  } else {
    localStorage.setItem(key, JSON.stringify(value));
  }
}
