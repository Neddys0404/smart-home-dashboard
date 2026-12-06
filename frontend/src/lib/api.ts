// Small API + formatting helpers shared across the app.
async function api<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const url = path;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  console.log("Request starting:", url);

  try {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
      signal: controller.signal,
    });

    console.log("API responded:", res.status, url);

    if (!res.ok) {
      throw new Error(`${res.status}: ${await res.text()}`);
    }

    return await res.json() as T;
  } catch (error) {
    console.error("API request failed:", url, error);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export { api };


export function timeAgo(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return 'Unknown';
  }

  // Python time.time() returns seconds.
  // JavaScript Date.now() returns milliseconds.
  // Also accept millisecond timestamps for compatibility.
  const timestampMs =
    timestamp < 1_000_000_000_000
      ? timestamp * 1000
      : timestamp;

  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - timestampMs) / 1000)
  );

  if (diffSeconds < 10) return 'Just now';
  if (diffSeconds < 60) return `${diffSeconds}s ago`;

  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(diffSeconds / 3600);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(diffSeconds / 86400);
  if (days < 7) return `${days}d ago`;

  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks}w ago`;

  const months = Math.floor(days / 30);
  if (days < 365) return `${months}mo ago`;

  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

export function weatherIconName(icon: string): string {
  if (icon.includes('sun')) return 'sun';
  if (icon.includes('rain') || icon.includes('drizzle')) return 'rain';
  if (icon.includes('snow') || icon.includes('thunder')) return icon.includes('thunder') ? 'bolt' : 'cloud';
  if (icon.includes('fog')) return 'cloud';
  return 'cloud';
}
