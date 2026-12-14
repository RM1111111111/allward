/** Browser version: photos are compressed and kept as data URIs in browser storage. */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const PHOTO_STORAGE: 'files' | 'browser' = 'browser';
const MAX_WIDTH = 720;

export async function storePhoto(sourceUri: string, _id: string): Promise<{ file: string; width: number; height: number; bytes: number }> {
  const first = await ImageManipulator.manipulate(sourceUri).renderAsync();
  const ref = first.width > MAX_WIDTH ? await ImageManipulator.manipulate(first).resize({ width: MAX_WIDTH, height: null }).renderAsync() : first;
  const out = await ref.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  const data = `data:image/jpeg;base64,${out.base64}`;
  return { file: data, width: out.width, height: out.height, bytes: data.length };
}

export function photoSource(file: string): string {
  return file;
}

export function removePhotoFile(_file: string): void {}

export function removeAllPhotoFiles(): void {}
