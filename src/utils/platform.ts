import {Capacitor} from '@capacitor/core';
import {Directory, Encoding, Filesystem} from '@capacitor/filesystem';
import {Preferences} from '@capacitor/preferences';
import {Share} from '@capacitor/share';

/** True inside the Android app, false in a browser. */
export const isNativeApp = Capacitor.isNativePlatform();

const STORAGE_PREFIX = 'slatetap_v1_';

/**
 * In the Android app, Preferences holds the lasting copy of the data, because the
 * WebView can lose its last few seconds of localStorage writes when the app is killed.
 * Call this before the first render, so the store can keep reading localStorage.
 */
export async function restoreSavedData(): Promise<void> {
  if (!isNativeApp) return;
  const {keys} = await Preferences.keys();
  await Promise.all(
    keys
      .filter((key) => key.startsWith(STORAGE_PREFIX))
      .map(async (key) => {
        const {value} = await Preferences.get({key});
        if (value !== null) localStorage.setItem(key, value);
      })
  );
}

export async function persist(key: string, value: string): Promise<void> {
  localStorage.setItem(key, value);
  if (isNativeApp) {
    await Preferences.set({key, value});
  }
}

/**
 * Downloads a file in the browser, or opens Android's share sheet in the app.
 * Returns false if the share sheet was closed without choosing anything.
 */
export async function saveTextFile(name: string, text: string, mimeType: string): Promise<boolean> {
  if (isNativeApp) {
    const {uri} = await Filesystem.writeFile({
      path: name,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    try {
      await Share.share({title: name, files: [uri]});
      return true;
    } catch {
      return false;
    }
  }
  const url = URL.createObjectURL(new Blob([text], {type: `${mimeType};charset=utf-8`}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}
