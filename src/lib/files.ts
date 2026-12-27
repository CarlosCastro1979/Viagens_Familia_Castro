const DB_NAME = "familia_castro_files";
const STORE = "files";
const SYNC_LIMIT = 450_000;

export type StoredFile = {
  id: string;
  blob: Blob;
  name: string;
  mime: string;
  size: number;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
}

export async function putFile(file: StoredFile) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(file);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("guardar ficheiro"));
  });
  db.close();
}

export async function getFile(id: string): Promise<StoredFile | null> {
  const db = await openDb();
  const result = await new Promise<StoredFile | null>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(id);
    request.onsuccess = () => resolve((request.result as StoredFile | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error("ler ficheiro"));
  });
  db.close();
  return result;
}

export async function deleteFile(id: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("apagar ficheiro"));
  });
  db.close();
}

export function programFileId(tripId: number) {
  return `program-${tripId}`;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error ?? new Error("ler ficheiro"));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, data] = dataUrl.split(",");
  const mime = /data:(.*?);/.exec(header)?.[1] || "application/octet-stream";
  const binary = atob(data || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function fileUrl(id: string, dataUrl?: string) {
  const stored = await getFile(id);
  if (stored) return URL.createObjectURL(stored.blob);
  if (dataUrl) return dataUrl;
  return null;
}

export function canSyncInline(size: number) {
  return size > 0 && size <= SYNC_LIMIT;
}

function jpegFromCanvas(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  if (file.type === "image/jpeg" && file.size <= 400_000 && Math.max(bitmap.width, bitmap.height) <= 1600) {
    bitmap.close();
    return file;
  }

  let max = 1600;
  let best: Blob | null = null;
  while (max >= 900) {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.drawImage(bitmap, 0, 0, width, height);
    for (const quality of [0.78, 0.66, 0.54]) {
      const blob = await jpegFromCanvas(canvas, quality);
      if (!blob) continue;
      if (!best || blob.size < best.size) best = blob;
      if (blob.size <= 400_000) {
        bitmap.close();
        return blob.size < file.size ? blob : file;
      }
    }
    max -= 250;
  }
  bitmap.close();
  if (best && best.size < file.size) return best;
  return file;
}

export function newFileId() {
  return `f_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
