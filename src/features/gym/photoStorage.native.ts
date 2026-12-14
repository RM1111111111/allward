/** Installed-app version: photos are saved as JPEG files in the app's private documents folder. */
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const PHOTO_STORAGE: 'files' | 'browser' = 'files';
const MAX_WIDTH = 1440;
const folder = () => new Directory(Paths.document, 'progress-photos');

export async function storePhoto(sourceUri: string, id: string): Promise<{ file: string; width: number; height: number; bytes: number }> {
  const first = await ImageManipulator.manipulate(sourceUri).renderAsync();
  const ref = first.width > MAX_WIDTH ? await ImageManipulator.manipulate(first).resize({ width: MAX_WIDTH, height: null }).renderAsync() : first;
  const out = await ref.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const name = `${id}.jpg`;
  const target = new File(dir, name);
  if (target.exists) target.delete();
  new File(out.uri).moveSync(target);
  return { file: name, width: out.width, height: out.height, bytes: target.size ?? 0 };
}

/** File names are stored (not full paths) because the app folder's path can change between app updates. */
export function photoSource(file: string): string {
  return new File(folder(), file).uri;
}

export function removePhotoFile(file: string): void {
  try {
    const f = new File(folder(), file);
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}

export function removeAllPhotoFiles(): void {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch {
    // Nothing to delete.
  }
}
