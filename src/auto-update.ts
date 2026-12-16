const CHECK_EVERY_MS = 60_000;
const COUNTDOWN_S = 5;
const LOOP_GUARD = 'ipi-auto-update-target';

async function serverBuildId(): Promise<string | null> {
  try {
    const response = await fetch('/api/build', { cache: 'no-store', credentials: 'same-origin' });
    if (!response.ok) return null;
    const id = (await response.json()).id;
    return typeof id === 'string' && id ? id : null;
  } catch {
    return null; // offline or restarting: try again later
  }
}

function announceAndReload(target: string) {
  // Never reload twice for the same build, so a stale cache cannot cause a reload loop.
  if (sessionStorage.getItem(LOOP_GUARD) === target) return;
  sessionStorage.setItem(LOOP_GUARD, target);
  if (document.visibilityState === 'hidden') { location.reload(); return; }
  const banner = document.createElement('div');
  banner.setAttribute('role', 'status');
  banner.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;padding:12px 18px;border-radius:12px;background:#111;color:#fff;font:600 14px system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.4)';
  document.body.append(banner);
  let left = COUNTDOWN_S;
  const tick = () => {
    banner.textContent = `A new version is available. Refreshing in ${left}s…`;
    if (left-- <= 0) location.reload(); else setTimeout(tick, 1000);
  };
  tick();
}

export function watchForNewVersion() {
  let announced = false;
  const check = async () => {
    if (announced) return;
    const current = await serverBuildId();
    if (current && current !== __BUILD_ID__) { announced = true; announceAndReload(current); }
  };
  setInterval(check, CHECK_EVERY_MS);
  addEventListener('focus', check);
  addEventListener('online', check);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void check(); });
  void check();
}
