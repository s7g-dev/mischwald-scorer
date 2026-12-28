import { registerSW } from 'virtual:pwa-register';
import { offers } from './pwa-rules';
import { $ } from './ui/dom';

const OFFLINE_NOTE_MS = 5000;

type InstallPrompt = Event & { prompt(): Promise<unknown> };

const { standalone } = navigator as Navigator & { standalone?: boolean };
// only Safari has navigator.standalone; the touch check keeps Macs out, while iPads (which report as Mac) stay in
const ios = standalone === false && navigator.maxTouchPoints > 1;
const installed = standalone === true || matchMedia('(display-mode: standalone)').matches;

const installButton = $<HTMLButtonElement>('install');
const updateBanner = $('update');

let installPrompt: InstallPrompt | undefined;
let forestEmpty = true;
let treeShown = false;
let updateReady = false;

function refresh(): void {
  const show = offers({ forestEmpty, treeShown, installed, canInstall: ios || !!installPrompt, updateReady });
  installButton.hidden = !show.install;
  updateBanner.hidden = !show.update;
}

export function setForestEmpty(empty: boolean): void {
  forestEmpty = empty;
  refresh();
}

export function setTreeShown(shown: boolean): void {
  treeShown = shown;
  refresh();
}

// attached on load: the event can fire before startup is done
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event as InstallPrompt;
  refresh();
});
window.addEventListener('appinstalled', () => {
  installPrompt = undefined;
  refresh();
});
installButton.onclick = () => {
  if (!installPrompt) return $<HTMLDialogElement>('install-ios').showModal();
  void installPrompt.prompt();
  installPrompt = undefined; // an event can be used only once
  refresh();
};
refresh();

/** Releases the camera first: an installed iOS app can lose the picture when it reloads while the camera runs. */
function reload(): void {
  const stream = $<HTMLVideoElement>('video').srcObject as MediaStream | null;
  stream?.getTracks().forEach((track) => track.stop());
  location.reload();
}

export function registerServiceWorker(): void {
  let tapped = false;
  let activated = false;
  const update = registerSW({
    onOfflineReady() {
      $('offline').textContent = 'Offline bereit';
      setTimeout(() => ($('offline').textContent = ''), OFFLINE_NOTE_MS);
    },
    onNeedRefresh() {
      updateReady = true;
      refresh();
    },
    // also fires when another tab or window applied the update: don't reload under a forest
    onNeedReload() {
      if (tapped) reload();
      else activated = true;
    },
    onRegisteredSW(_url, registration) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration?.update().catch(() => {}); // offline
      });
    },
  });
  $('update').querySelector('button')!.onclick = () => {
    tapped = true;
    if (activated) reload();
    else void update();
  };
}
