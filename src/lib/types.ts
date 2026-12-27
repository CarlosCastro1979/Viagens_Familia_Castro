export type Currency = "EUR" | "BRL" | "AUD" | "USD";
export type ExpenseStatus = "paid" | "forecast";

export type Split = {
  persons: string[];
  shareOrig: number;
  shareCurrency: Currency;
  shareEUR: number;
  /** Per-person amounts in shareCurrency. Absent means an equal split. */
  shares?: { person: string; amount: number }[];
};

export type Attachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  /** Small files travel with the trip so the other phone can open them. */
  dataUrl?: string;
};

export type Expense = {
  id: number;
  desc: string;
  cat: string;
  status: ExpenseStatus;
  amount: number;
  currency: Currency;
  date: string;
  notes: string;
  eur: number;
  split: Split | null;
  attachments?: Attachment[];
};

export type ProgramDay = {
  start: string;
  end: string;
  label: string;
  title: string;
  body: string;
  who: string;
};

export type ProgramStay = {
  night: string;
  who: string;
  place: string;
  cost: string;
  status: string;
};

export type ProgramGalleryItem = {
  src: string;
  label: string;
};

export type TripProgram = {
  fileName: string;
  title: string;
  rangeLabel: string;
  pdfPath?: string;
  gallery?: ProgramGalleryItem[];
  days: ProgramDay[];
  stays?: ProgramStay[];
  uploadedAt?: string;
};

export type Trip = {
  id: number;
  name: string;
  start: string;
  end: string;
  icon: string;
  persons: string[];
  expenses: Expense[];
  program?: TripProgram;
};

export type Rates = {
  AUD: number;
  BRL: number;
  USD: number;
};

export type AppData = {
  rates: Rates;
  trips: Trip[];
  activeTrip: number | null;
};
