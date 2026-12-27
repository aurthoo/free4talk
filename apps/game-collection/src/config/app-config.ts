const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function resolveGameDestination(value: string | undefined): string | undefined {
  const candidate = value?.trim();
  if (!candidate) return undefined;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error('Game destination must be an absolute URL.');
  }

  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))) {
    throw new Error('Game destination must use HTTPS (HTTP is allowed only for localhost).');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Game destination must not contain credentials, query parameters, or fragments.');
  }

  return url.toString();
}

export const gameDestinations: Readonly<Record<string, string | undefined>> = Object.freeze({
  'tic-tac-toe': resolveGameDestination(import.meta.env.VITE_TIC_TAC_TOE_APP_URL),
});
