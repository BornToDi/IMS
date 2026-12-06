function numericField(value, multipart) {
  return multipart && typeof value === 'string' && value.trim() ? Number(value) : value;
}

function parseChatLocation(body, { multipart = false } = {}) {
  const present = value => value !== undefined && value !== null && value !== '';
  const { latitude, longitude, locationLabel, locationAccuracy, locationTimestamp } = body;
  if (![latitude, longitude, locationLabel, locationAccuracy, locationTimestamp].some(present)) return {};

  const lat = numericField(latitude, multipart);
  const lon = numericField(longitude, multipart);
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) return null;
  if (present(locationLabel) && typeof locationLabel !== 'string') return null;
  const coordinates = { latitude: lat, longitude: lon, locationLabel: locationLabel?.trim() || null };

  // Older clients and attendance records may supply coordinates without capture metadata.
  if (!present(locationAccuracy) && !present(locationTimestamp)) return coordinates;

  const accuracy = numericField(locationAccuracy, multipart);
  const capturedAt = numericField(locationTimestamp, multipart);
  if (!Number.isFinite(accuracy) || accuracy < 0 || !Number.isSafeInteger(capturedAt) || capturedAt <= 0) return null;
  const age = Date.now() - capturedAt;
  if (age > 5 * 60_000 || age < -60_000) return {};

  return { ...coordinates, locationAccuracy: accuracy, locationTimestamp: new Date(capturedAt) };
}

module.exports = { parseChatLocation };
