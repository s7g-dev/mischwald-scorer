export async function startCamera(video: HTMLVideoElement): Promise<void> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
    throw new Error('Kamera nicht verfügbar: Die Seite muss über HTTPS geöffnet werden.');
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    });
    await video.play();
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === 'NotAllowedError') throw new Error('Kamerazugriff verweigert. Bitte Zugriff im Browser erlauben.');
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new Error('Keine Kamera gefunden.');
    throw new Error(`Kamera konnte nicht gestartet werden: ${(e as Error).message}`);
  }
}
