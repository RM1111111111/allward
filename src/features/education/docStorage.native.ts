/** Installed app: study documents are copied into the app's private documents folder. */
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const DOC_FILES = true;
const folder = () => new Directory(Paths.document, 'study-docs');
const MAX_WIDTH = 1600;

/** Copies a picked PDF in. Returns the stored name (not a full path, which can change between updates). */
export async function storePdf(sourceUri: string, id: string): Promise<{ file: string; bytes: number }> {
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const name = `${id}.pdf`;
  const target = new File(dir, name);
  if (target.exists) target.delete();
  await new File(sourceUri).copy(target);
  return { file: name, bytes: target.size ?? 0 };
}

/** Shrinks a photo of notes to a sharp-enough JPEG and stores it. */
export async function storeImage(sourceUri: string, id: string): Promise<{ file: string; bytes: number }> {
  const first = await ImageManipulator.manipulate(sourceUri).renderAsync();
  const ref = first.width > MAX_WIDTH ? await ImageManipulator.manipulate(first).resize({ width: MAX_WIDTH, height: null }).renderAsync() : first;
  const out = await ref.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const name = `${id}.jpg`;
  const target = new File(dir, name);
  if (target.exists) target.delete();
  new File(out.uri).moveSync(target);
  return { file: name, bytes: target.size ?? 0 };
}

export function docUri(file: string): string {
  return new File(folder(), file).uri;
}

export async function readDocBase64(file: string): Promise<string> {
  return new File(folder(), file).base64();
}

export function removeDocFile(file: string): void {
  try {
    const f = new File(folder(), file);
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}

export function removeAllDocFiles(): void {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch {
    // Nothing to delete.
  }
}
