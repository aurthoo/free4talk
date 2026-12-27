export function sendBootstrapMessage(
  send: () => boolean,
  onFailure: () => void,
): boolean {
  try {
    if (send()) return true;
  } catch {
    // Host bridge failures must not escape the bootstrap lifecycle.
  }
  onFailure();
  return false;
}
