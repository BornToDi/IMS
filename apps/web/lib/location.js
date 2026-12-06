const placeCache = new Map()
const pendingPlaces = new Map()
const failedPlaces = new Map()
const PLACE_CACHE_VERSION = 'v7'
const API_BASE_URL = ''

function cacheKey(latitude, longitude) {
  return `${Number(latitude).toFixed(5)},${Number(longitude).toFixed(5)}:${typeof navigator === 'undefined' ? 'en' : navigator.language || 'en'}`
}

export function isGenericLocationLabel(label) {
  return !label || ['Update location', 'Shared live location', 'Live location', 'Place name unavailable', 'Tap to view exact location'].includes(label)
}

export function placeRetryDelay(latitude, longitude) {
  return Math.max(1000, (failedPlaces.get(cacheKey(latitude, longitude)) || Date.now() + 60000) - Date.now() + 1000)
}

export async function resolvePlaceName(latitude, longitude) {
  const key = cacheKey(latitude, longitude)
  if (placeCache.has(key)) return placeCache.get(key)
  if (pendingPlaces.has(key)) return pendingPlaces.get(key)
  if ((failedPlaces.get(key) || 0) > Date.now()) return 'Tap to view exact location'

  try {
    const stored = window.localStorage.getItem(`place:${PLACE_CACHE_VERSION}:${key}`)
    if (stored && !isGenericLocationLabel(stored)) {
      placeCache.set(key, stored)
      return stored
    }
  } catch {}

  const lookup = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/location/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&language=${encodeURIComponent(navigator.language || 'en')}`, { signal: AbortSignal.timeout(15000) })
      if (!response.ok) {
        const retry = Number(response.headers.get('Retry-After')) || 60
        failedPlaces.set(key, Date.now() + Math.max(30, retry) * 1000)
        throw new Error('Place lookup failed')
      }
      const data = await response.json()
      const place = data?.name
      if (typeof place !== 'string' || isGenericLocationLabel(place)) throw new Error('Place name missing')
      failedPlaces.delete(key)
      placeCache.set(key, place)
      try { window.localStorage.setItem(`place:${PLACE_CACHE_VERSION}:${key}`, place) } catch {}
      return place
    } catch {
      if (!failedPlaces.has(key)) failedPlaces.set(key, Date.now() + 60000)
      return 'Tap to view exact location'
    } finally {
      pendingPlaces.delete(key)
    }
  })()

  pendingPlaces.set(key, lookup)
  return lookup
}

async function getBrowserPosition(maximumAge) {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    throw new Error('Open this site using HTTPS to allow current location access')
  }
  if (typeof window === 'undefined' || !navigator.geolocation) {
    throw new Error('Location is not supported on this browser')
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      error => reject(new Error(
        ({ 1: 'Location permission denied', 2: 'Current location unavailable', 3: 'Location request timed out' })[error?.code] ||
        error?.message || 'Current location unavailable'
      )),
      { enableHighAccuracy: true, timeout: 12000, maximumAge }
    )
  })
}

export async function getCurrentChatLocation() {
  const requestedAt = Date.now()
  const { coords, timestamp } = await getBrowserPosition(0)
  const { latitude, longitude, accuracy } = coords
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
      !Number.isFinite(accuracy) || accuracy < 0 ||
      !Number.isSafeInteger(timestamp) || timestamp < requestedAt || timestamp > Date.now()) {
    throw new Error('A fresh location is unavailable')
  }
  return { latitude, longitude, locationAccuracy: accuracy, locationTimestamp: timestamp }
}

export async function getCurrentLocationWithPlace({ maximumAge = 30000 } = {}) {
  const { coords: { latitude, longitude } } = await getBrowserPosition(maximumAge)
  return { latitude, longitude, locationLabel: await resolvePlaceName(latitude, longitude) }
}
