import {Directory, Encoding, Filesystem} from '@capacitor/filesystem';
import {persist} from './platform';

export const LAST_BACKUP_KEY = 'slatetap_v1_last_backup';
const FOLDER = 'SlateTap';
const KEEP = 7;

/**
 * Writes one backup a day to Documents/SlateTap, which stays on the phone after an uninstall.
 * Returns false if Android would not let it.
 */
export async function backUpToday(todayKey: string, makeBackup: () => string): Promise<boolean> {
  if (localStorage.getItem(LAST_BACKUP_KEY) === todayKey) return true;
  const write = (name: string) =>
    Filesystem.writeFile({
      path: `${FOLDER}/${name}.json`,
      data: makeBackup(),
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
  try {
    await write(`slatetap-${todayKey}`);
  } catch {
    try {
      // A file with that name from an earlier install cannot be replaced.
      await write(`slatetap-${todayKey}-${Date.now()}`);
    } catch {
      return false;
    }
  }
  await persist(LAST_BACKUP_KEY, todayKey);

  try {
    const {files} = await Filesystem.readdir({path: FOLDER, directory: Directory.Documents});
    const old = files
      .map((f) => f.name)
      .filter((name) => /^slatetap-\d{4}-\d{2}-\d{2}(-\d+)?\.json$/.test(name))
      .sort()
      .slice(0, -KEEP);
    for (const name of old) {
      await Filesystem.deleteFile({path: `${FOLDER}/${name}`, directory: Directory.Documents});
    }
  } catch {
    // Old copies are harmless.
  }
  return true;
}
