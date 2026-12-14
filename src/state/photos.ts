import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { patchById } from './helpers';
import type { ProgressPhoto } from '@/features/gym/photos';
import { removeAllPhotoFiles, removePhotoFile } from '@/features/gym/photoStorage';

type Editable = Pick<ProgressPhoto, 'date' | 'pose' | 'weightKg' | 'note'>;

interface PhotosState {
  photos: ProgressPhoto[];
  addPhoto: (p: ProgressPhoto) => void;
  updatePhoto: (id: string, patch: Partial<Editable>) => void;
  /** Deletes the record and the image file. */
  deletePhoto: (id: string) => void;
  /** Deletes every photo record and file (used by "Erase all data"). */
  resetAll: () => void;
}

export const usePhotos = create<PhotosState>()(
  persist(
    (set, get) => ({
      photos: [],
      addPhoto: (p) => set((s) => ({ photos: [...s.photos, p] })),
      updatePhoto: (id, patch) => set((s) => ({ photos: patchById(s.photos, id, patch) })),
      deletePhoto: (id) => {
        const p = get().photos.find((x) => x.id === id);
        if (p) removePhotoFile(p.file);
        set((s) => ({ photos: s.photos.filter((x) => x.id !== id) }));
      },
      resetAll: () => {
        removeAllPhotoFiles();
        set({ photos: [] });
      },
    }),
    { name: 'allward.photos', storage, version: 1 },
  ),
);
