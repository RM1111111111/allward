/** Browser preview: documents aren't stored (paste notes instead); ALLWARD AI itself needs the phone app. */
export const DOC_FILES = false;

export async function storePdf(_sourceUri: string, _id: string): Promise<{ file: string; bytes: number }> {
  throw new Error('Documents are stored in the phone app only.');
}

export async function storeImage(_sourceUri: string, _id: string): Promise<{ file: string; bytes: number }> {
  throw new Error('Documents are stored in the phone app only.');
}

export function docUri(file: string): string {
  return file;
}

export async function readDocBase64(_file: string): Promise<string> {
  throw new Error('Documents are stored in the phone app only.');
}

export function removeDocFile(_file: string): void {}

export function removeAllDocFiles(): void {}
