"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AUSTRALIA_PROGRAM, AUSTRALIA_TRIP_ID } from "@/data/australia-program";
import { SEED } from "@/data/seed";
import {
  blobToDataUrl,
  canSyncInline,
  compressImage,
  deleteFile,
  getFile,
  newFileId,
  programFileId,
  putFile,
} from "@/lib/files";
import { toEUR } from "@/lib/format";
import { CARLOS, HOUSEHOLD, JOAO, stripPersonFromSplit, withHousehold } from "@/lib/household";
import { extractPdfText, parseProgramText } from "@/lib/program";
import {
  readCloudConfig,
  saveToCloud,
  seedCloudIfEmpty,
  writeCloudConfig,
  type CloudConfig,
} from "@/lib/supabase";
import type {
  AppData,
  Attachment,
  Currency,
  Expense,
  ExpenseStatus,
  Rates,
  Split,
  Trip,
  TripProgram,
} from "@/lib/types";

const STORAGE_KEY = "familia_castro_trips";
const MAX_FILE_BYTES = 8 * 1024 * 1024;

export type SyncStatus = "loading" | "local" | "saving" | "cloud" | "error";

type ExpenseDraft = {
  desc: string;
  cat: string;
  status: ExpenseStatus;
  amount: number;
  currency: Currency;
  date: string;
  notes: string;
  split: Split | null;
  attachments?: Attachment[];
};

type Store = {
  ready: boolean;
  data: AppData;
  trip: Trip | null;
  toast: string | null;
  sync: SyncStatus;
  syncError: string | null;
  cloud: CloudConfig;
  showToast: (message: string) => void;
  selectTrip: (id: number) => void;
  createTrip: (input: { name: string; start: string; end: string; icon: string }) => void;
  deleteTrip: (id: number) => void;
  addPerson: (name: string) => boolean;
  removePerson: (name: string) => void;
  addExpense: (draft: ExpenseDraft) => number | null;
  updateExpense: (id: number, draft: ExpenseDraft, quiet?: boolean) => void;
  deleteExpense: (id: number) => void;
  addExpenseFiles: (expenseId: number, files: File[]) => Promise<void>;
  removeExpenseFile: (expenseId: number, attachmentId: string) => Promise<void>;
  saveTripProgram: (file: File) => Promise<void>;
  saveRates: (rates: Rates) => void;
  exportJson: () => void;
  importJson: (raw: string) => boolean;
  clearAll: () => void;
  saveCloud: (config: CloudConfig) => Promise<void>;
  syncNow: () => Promise<void>;
};

const StoreContext = createContext<Store | null>(null);

function cloneSeed() {
  return structuredClone(SEED);
}

function isAustraliaTrip(trip: Trip) {
  return trip.id === AUSTRALIA_TRIP_ID || /austral/i.test(trip.name);
}

function withDefaultProgram(data: AppData): { data: AppData; changed: boolean } {
  let changed = false;
  const trips = data.trips.map((trip) => {
    if (trip.program?.days?.length) return trip;
    if (!isAustraliaTrip(trip)) return trip;
    changed = true;
    return { ...trip, program: AUSTRALIA_PROGRAM };
  });
  return { data: changed ? { ...data, trips } : data, changed };
}

function prepareData(data: AppData): { data: AppData; changed: boolean } {
  const program = withDefaultProgram(data);
  const household = withHousehold(program.data);
  return { data: household.data, changed: program.changed || household.changed };
}

function readStored(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return prepareData(cloneSeed()).data;
    const parsed = JSON.parse(raw) as AppData;
    return prepareData(parsed?.trips ? parsed : cloneSeed()).data;
  } catch {
    return prepareData(cloneSeed()).data;
  }
}

let memory: AppData | null = null;
const listeners = new Set<() => void>();
let syncStatus: SyncStatus = "local";
let syncError: string | null = null;
const syncListeners = new Set<() => void>();
let saveTimer: number | null = null;
let dataRevision = 0;
let unsyncedLocal = false;
let cloudSaveInFlight = 0;

function emit() {
  for (const listener of listeners) listener();
}

function emitSync() {
  for (const listener of syncListeners) listener();
}

function setSync(status: SyncStatus, error: string | null = null) {
  syncStatus = status;
  syncError = error;
  emitSync();
}

function getSnapshot() {
  if (!memory) memory = readStored();
  return memory;
}

function getServerSnapshot() {
  return SEED;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function writeLocal(next: AppData) {
  dataRevision += 1;
  memory = next;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  emit();
}

function cloudBusy() {
  return Boolean(saveTimer) || cloudSaveInFlight > 0 || unsyncedLocal;
}

function queueCloudSave() {
  const config = readCloudConfig();
  if (!config.key) {
    unsyncedLocal = false;
    setSync("local");
    return;
  }
  unsyncedLocal = true;
  if (saveTimer) window.clearTimeout(saveTimer);
  setSync("saving");
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    void flushCloudSave();
  }, 400);
}

async function flushCloudSave() {
  const config = readCloudConfig();
  if (!config.key) {
    unsyncedLocal = false;
    setSync("local");
    return;
  }
  if (cloudSaveInFlight > 0) {
    unsyncedLocal = true;
    return;
  }
  cloudSaveInFlight += 1;
  const revision = dataRevision;
  try {
    await saveToCloud(getSnapshot(), config);
    if (dataRevision === revision && !saveTimer) {
      unsyncedLocal = false;
      setSync("cloud");
    } else {
      queueCloudSave();
    }
  } catch (error) {
    setSync("error", error instanceof Error ? error.message : "Erro na nuvem");
  } finally {
    cloudSaveInFlight -= 1;
    if (unsyncedLocal && !saveTimer && cloudSaveInFlight === 0 && syncStatus !== "error") {
      queueCloudSave();
    }
  }
}

function write(next: AppData) {
  writeLocal(next);
  queueCloudSave();
}

function persist(updater: (current: AppData) => AppData) {
  write(updater(getSnapshot()));
}

function recalcTrip(trip: Trip, rates: Rates): Trip {
  return {
    ...trip,
    expenses: trip.expenses.map((expense) => {
      const eur = toEUR(expense.amount, expense.currency, rates);
      const split = expense.split
        ? {
            ...expense.split,
            shareEUR: toEUR(expense.split.shareOrig, expense.split.shareCurrency, rates),
          }
        : null;
      return { ...expense, eur, split };
    }),
  };
}

function imageMime(file: File) {
  if (file.type.startsWith("image/")) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".gif")) return "image/gif";
  if (name.endsWith(".heic") || name.endsWith(".heif")) return "image/heic";
  return "";
}

async function hydrateFromCloud() {
  const config = readCloudConfig();
  if (!config.key) {
    const local = prepareData(getSnapshot());
    if (local.changed) writeLocal(local.data);
    setSync("local");
    return;
  }
  if (cloudBusy()) return;
  const seen = dataRevision;
  setSync("loading");
  try {
    const remote = await seedCloudIfEmpty(getSnapshot(), config);
    if (dataRevision !== seen || cloudBusy()) {
      if (unsyncedLocal || saveTimer || cloudSaveInFlight > 0) setSync("saving");
      else setSync("cloud");
      return;
    }
    const merged = prepareData(remote);
    writeLocal(merged.data);
    if (merged.changed) queueCloudSave();
    else setSync("cloud");
  } catch (error) {
    setSync("error", error instanceof Error ? error.message : "Erro na nuvem");
  }
}

async function filesToAttachments(files: File[]) {
  const attachments: Attachment[] = [];
  for (const file of files) {
    const image = imageMime(file);
    const mime = file.type || image || "application/octet-stream";
    const allowed =
      Boolean(image) || mime === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!allowed) throw new Error("Só fotos ou PDF.");
    if (file.size > MAX_FILE_BYTES) throw new Error("Ficheiro maior que 8 MB.");
    const source = image && !file.type.startsWith("image/") ? new File([file], file.name, { type: image }) : file;
    const blob = image ? await compressImage(source) : file;
    const id = newFileId();
    await putFile({
      id,
      blob,
      name: file.name,
      mime: blob.type || mime,
      size: blob.size,
    });
    attachments.push({
      id,
      name: file.name,
      mime: blob.type || mime,
      size: blob.size,
    });
  }
  return attachments;
}

async function withInlineCopies(attachments: Attachment[]) {
  const next: Attachment[] = [];
  for (const attachment of attachments) {
    if (!canSyncInline(attachment.size)) {
      next.push(attachment);
      continue;
    }
    const stored = await getFile(attachment.id);
    if (!stored) {
      next.push(attachment);
      continue;
    }
    next.push({ ...attachment, dataUrl: await blobToDataUrl(stored.blob) });
  }
  return next;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const data = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const sync = useSyncExternalStore(
    (listener) => {
      syncListeners.add(listener);
      return () => syncListeners.delete(listener);
    },
    () => syncStatus,
    () => "local" as SyncStatus,
  );
  const error = useSyncExternalStore(
    (listener) => {
      syncListeners.add(listener);
      return () => syncListeners.delete(listener);
    },
    () => syncError,
    () => null,
  );

  useEffect(() => {
    void hydrateFromCloud();

    function onVisible() {
      if (document.visibilityState === "visible" && syncStatus !== "saving") {
        void hydrateFromCloud();
      }
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && syncStatus !== "saving") {
        void hydrateFromCloud();
      }
    }, 20000);

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  const toastRef = useRef<number | null>(null);
  const toastSnapshot = useRef<string | null>(null);
  const toastListeners = useRef(new Set<() => void>());

  const subscribeToast = useCallback((listener: () => void) => {
    toastListeners.current.add(listener);
    return () => toastListeners.current.delete(listener);
  }, []);
  const getToast = useCallback(() => toastSnapshot.current, []);
  const toast = useSyncExternalStore(subscribeToast, getToast, getToast);

  const showToast = useCallback((message: string) => {
    toastSnapshot.current = message;
    toastListeners.current.forEach((listener) => listener());
    if (toastRef.current) window.clearTimeout(toastRef.current);
    toastRef.current = window.setTimeout(() => {
      toastSnapshot.current = null;
      toastListeners.current.forEach((listener) => listener());
    }, 2200);
  }, []);

  const trip = data.trips.find((item) => item.id === data.activeTrip) ?? null;

  const value = useMemo<Store>(
    () => ({
      ready: true,
      data,
      trip,
      toast,
      sync,
      syncError: error,
      cloud: readCloudConfig(),
      showToast,
      selectTrip(id) {
        persist((current) => ({ ...current, activeTrip: id }));
        showToast("Viagem seleccionada!");
      },
      createTrip({ name, start, end, icon }) {
        const next: Trip = {
          id: Date.now(),
          name,
          start,
          end,
          icon,
          expenses: [],
          persons: [...HOUSEHOLD],
        };
        persist((current) => ({
          ...current,
          trips: [next, ...current.trips],
          activeTrip: next.id,
        }));
        showToast("✓ Viagem criada! Podes começar a lançar despesas.");
      },
      deleteTrip(id) {
        persist((current) => {
          const trips = current.trips.filter((item) => item.id !== id);
          return {
            ...current,
            trips,
            activeTrip:
              current.activeTrip === id ? (trips[0]?.id ?? null) : current.activeTrip,
          };
        });
        showToast("Viagem apagada");
      },
      addPerson(name) {
        const trimmed = name.trim();
        const currentTrip =
          getSnapshot().trips.find((item) => item.id === getSnapshot().activeTrip) ?? null;
        if (!trimmed || !currentTrip) return false;
        if (trimmed === "Mulher" || trimmed === "Marta") {
          showToast("As contas são só entre Carlos e João");
          return false;
        }
        if ((currentTrip.persons || []).includes(trimmed)) {
          showToast("Pessoa já existe");
          return false;
        }
        persist((current) => ({
          ...current,
          trips: current.trips.map((item) =>
            item.id === current.activeTrip
              ? { ...item, persons: [...(item.persons || [...HOUSEHOLD]), trimmed] }
              : item,
          ),
        }));
        return true;
      },
      addExpense(draft) {
        const current = getSnapshot();
        const currentTrip = current.trips.find((item) => item.id === current.activeTrip);
        if (!currentTrip) return null;
        const expense: Expense = {
          id: Date.now(),
          ...draft,
          eur: toEUR(draft.amount, draft.currency, current.rates),
        };
        persist((latest) => ({
          ...latest,
          trips: latest.trips.map((item) =>
            item.id === latest.activeTrip
              ? { ...item, expenses: [expense, ...(item.expenses || [])] }
              : item,
          ),
        }));
        showToast("✓ Despesa adicionada!");
        return expense.id;
      },
      updateExpense(id, draft, quiet) {
        persist((current) => ({
          ...current,
          trips: current.trips.map((item) => {
            if (item.id !== current.activeTrip) return item;
            return {
              ...item,
              expenses: item.expenses.map((expense) =>
                expense.id === id
                  ? {
                      ...expense,
                      ...draft,
                      attachments: draft.attachments ?? expense.attachments,
                      eur: toEUR(draft.amount, draft.currency, current.rates),
                    }
                  : expense,
              ),
            };
          }),
        }));
        if (!quiet) showToast("✓ Despesa actualizada!");
      },
      deleteExpense(id) {
        const currentTrip =
          getSnapshot().trips.find((item) => item.id === getSnapshot().activeTrip) ?? null;
        const expense = currentTrip?.expenses.find((item) => item.id === id);
        persist((current) => ({
          ...current,
          trips: current.trips.map((item) =>
            item.id === current.activeTrip
              ? { ...item, expenses: item.expenses.filter((itemExpense) => itemExpense.id !== id) }
              : item,
          ),
        }));
        expense?.attachments?.forEach((attachment) => {
          void deleteFile(attachment.id);
        });
      },
      async addExpenseFiles(expenseId, files) {
        if (!files.length) return;
        try {
          const attachments = await filesToAttachments(files);
          const attach = (items: Attachment[]) =>
            persist((current) => ({
              ...current,
              trips: current.trips.map((item) =>
                item.id === current.activeTrip
                  ? {
                      ...item,
                      expenses: item.expenses.map((expense) =>
                        expense.id === expenseId
                          ? {
                              ...expense,
                              attachments: [
                                ...(expense.attachments ?? []).filter(
                                  (attachment) => !items.some((itemAttachment) => itemAttachment.id === attachment.id),
                                ),
                                ...items,
                              ],
                            }
                          : expense,
                      ),
                    }
                  : item,
              ),
            }));
          attach(attachments);
          showToast(attachments.length === 1 ? "✓ Ficheiro guardado" : "✓ Ficheiros guardados");
          const synced = await withInlineCopies(attachments);
          if (synced.some((attachment, index) => attachment.dataUrl !== attachments[index]?.dataUrl)) {
            attach(synced);
          }
        } catch (error) {
          showToast(error instanceof Error ? error.message : "Erro a guardar o ficheiro");
        }
      },
      async removeExpenseFile(expenseId, attachmentId) {
        persist((current) => ({
          ...current,
          trips: current.trips.map((item) =>
            item.id === current.activeTrip
              ? {
                  ...item,
                  expenses: item.expenses.map((expense) =>
                    expense.id === expenseId
                      ? {
                          ...expense,
                          attachments: (expense.attachments ?? []).filter(
                            (attachment) => attachment.id !== attachmentId,
                          ),
                        }
                      : expense,
                  ),
                }
              : item,
          ),
        }));
        await deleteFile(attachmentId);
        showToast("Ficheiro removido");
      },
      async saveTripProgram(file) {
        const currentTrip =
          getSnapshot().trips.find((item) => item.id === getSnapshot().activeTrip) ?? null;
        if (!currentTrip) {
          showToast("Selecciona uma viagem");
          return;
        }
        if (file.size > MAX_FILE_BYTES) {
          showToast("O PDF é maior que 8 MB.");
          return;
        }
        try {
          const text = await extractPdfText(file);
          const program: TripProgram = parseProgramText(text, {
            start: currentTrip.start,
            end: currentTrip.end,
            fileName: file.name,
          });
          if (!program.days.length) {
            showToast("Não encontrei dias no PDF. Tenta outro ficheiro.");
            return;
          }
          await putFile({
            id: programFileId(currentTrip.id),
            blob: file,
            name: file.name,
            mime: file.type || "application/pdf",
            size: file.size,
          });
          persist((current) => ({
            ...current,
            trips: current.trips.map((item) =>
              item.id === currentTrip.id ? { ...item, program } : item,
            ),
          }));
          showToast(`✓ Programa com ${program.days.length} dias`);
        } catch (error) {
          showToast(error instanceof Error ? error.message : "Erro a ler o PDF");
        }
      },
      removePerson(name) {
        if (name === CARLOS || name === JOAO) {
          showToast("Carlos e João ficam na conta");
          return;
        }
        persist((current) => ({
          ...current,
          trips: current.trips.map((item) =>
            item.id === current.activeTrip
              ? {
                  ...item,
                  persons: (item.persons || []).filter((person) => person !== name),
                  expenses: item.expenses.map((expense) => ({
                    ...expense,
                    split: stripPersonFromSplit(expense.split, name, current.rates),
                  })),
                }
              : item,
          ),
        }));
      },
      saveRates(rates) {
        persist((current) => ({
          ...current,
          rates,
          trips: current.trips.map((item) => recalcTrip(item, rates)),
        }));
        showToast("✓ Câmbios guardados!");
      },
      exportJson() {
        const blob = new Blob([JSON.stringify(getSnapshot(), null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `familia_castro_backup_${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
        showToast("✓ Backup exportado!");
      },
      importJson(raw) {
        try {
          const parsed = JSON.parse(raw) as AppData;
          if (!parsed.trips) {
            showToast("JSON inválido");
            return false;
          }
          write(prepareData(parsed).data);
          showToast("✓ Dados importados!");
          return true;
        } catch {
          showToast("Erro a ler o JSON");
          return false;
        }
      },
      clearAll() {
        write({ trips: [], rates: { AUD: 0.6, BRL: 0.16, USD: 0.92 }, activeTrip: null });
        showToast("Todos os dados apagados");
      },
      async saveCloud(config) {
        writeCloudConfig(config);
        await hydrateFromCloud();
        showToast(syncStatus === "cloud" ? "✓ Ligado ao Supabase" : "Ligação guardada");
      },
      async syncNow() {
        if (saveTimer) {
          window.clearTimeout(saveTimer);
          saveTimer = null;
        }
        while (cloudSaveInFlight > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 40));
        }
        if (unsyncedLocal) await flushCloudSave();
        await hydrateFromCloud();
        if (syncStatus === "cloud") showToast("✓ Sincronizado");
        else if (syncStatus === "error") showToast(syncError || "Erro na nuvem");
      },
    }),
    [data, error, showToast, sync, toast, trip],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error("useStore deve ser usado dentro de StoreProvider");
  }
  return store;
}
