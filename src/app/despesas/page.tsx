"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AttachmentPicker } from "@/components/attachment-picker";
import { AttachmentViewer } from "@/components/attachment-viewer";
import { Field, SelectField } from "@/components/field";
import { SplitEditor } from "@/components/split-editor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CATEGORIES, CURRENCIES } from "@/lib/categories";
import { formatDate, formatEUR, formatOriginal } from "@/lib/format";
import { isManualSplit, seedEqualAmounts, splitFromForm, splitSummary } from "@/lib/split";
import { joaoShareLabel } from "@/lib/settle";
import { useStore } from "@/lib/store";
import type { Attachment, Currency, Expense, ExpenseStatus } from "@/lib/types";

const FILTERS = [
  { id: "all", label: "Todos" },
  { id: "paid", label: "✓ Pagos" },
  { id: "forecast", label: "⏳ Previsão" },
  { id: "split", label: "👥 Divididos" },
  { id: "voos", label: "✈️ Voos" },
  { id: "motorhome", label: "🚐 Motorhome" },
  { id: "hoteis", label: "🏨 Hotéis" },
  { id: "entradas", label: "🎫 Tours" },
  { id: "restaurantes", label: "🍽️ Rest." },
  { id: "supermercados", label: "🛒 Super" },
  { id: "combustivel", label: "⛽ Gasolina" },
  { id: "parques", label: "🏕️ Parques" },
];

export default function ExpensesPage() {
  const { trip, data, updateExpense, deleteExpense, addPerson, addExpenseFiles, removeExpenseFile } =
    useStore();
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState<Expense | null>(null);
  const [draft, setDraft] = useState({
    desc: "",
    cat: "outros",
    status: "forecast" as ExpenseStatus,
    amount: "",
    currency: "EUR" as Currency,
    date: "",
    notes: "",
  });
  const [splitOn, setSplitOn] = useState(false);
  const [manual, setManual] = useState(false);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [newPerson, setNewPerson] = useState("");
  const [savedNote, setSavedNote] = useState(false);
  const [viewing, setViewing] = useState<Attachment | null>(null);
  const [pendingNames, setPendingNames] = useState<string[]>([]);
  const baselineRef = useRef("");
  const editingLive = trip?.expenses.find((expense) => expense.id === editing?.id) ?? editing;

  const persons = useMemo(() => {
    const fromTrip = trip?.persons ?? [];
    const fromSplit = editing?.split?.persons ?? [];
    return [...new Set([...fromTrip, ...fromSplit])];
  }, [editing, trip]);
  const parsedAmount = parseFloat(draft.amount) || 0;
  const activePeople = persons.filter((person) => selected[person] !== false);

  const filtered = useMemo(() => {
    const expenses = trip?.expenses ?? [];
    if (filter === "paid") return expenses.filter((item) => item.status === "paid");
    if (filter === "forecast") return expenses.filter((item) => item.status === "forecast");
    if (filter === "split") return expenses.filter((item) => item.split);
    if (filter !== "all") return expenses.filter((item) => item.cat === filter);
    return expenses;
  }, [filter, trip]);

  function openEdit(expense: Expense) {
    setEditing(expense);
    setDraft({
      desc: expense.desc,
      cat: expense.cat,
      status: expense.status,
      amount: String(expense.amount),
      currency: expense.currency,
      date: expense.date,
      notes: expense.notes,
    });
    const hasSplit = Boolean(expense.split?.persons.length);
    setSplitOn(hasSplit);
    setManual(isManualSplit(expense.split));
    const nextAmounts: Record<string, string> = {};
    expense.split?.shares?.forEach((share) => {
      nextAmounts[share.person] = String(share.amount);
    });
    setAmounts(nextAmounts);
    const next: Record<string, boolean> = {};
    const names = [...new Set([...(trip?.persons ?? []), ...(expense.split?.persons ?? [])])];
    names.forEach((person) => {
      next[person] = hasSplit ? Boolean(expense.split?.persons.includes(person)) : true;
    });
    setSelected(next);
    setNewPerson("");
    setSavedNote(false);
    baselineRef.current = JSON.stringify({
      desc: expense.desc,
      cat: expense.cat,
      status: expense.status,
      amount: String(expense.amount),
      currency: expense.currency,
      date: expense.date,
      notes: expense.notes,
      splitOn: hasSplit,
      manual: isManualSplit(expense.split),
      amounts: nextAmounts,
      selected: next,
    });
  }

  function formSnapshot() {
    return JSON.stringify({
      desc: draft.desc,
      cat: draft.cat,
      status: draft.status,
      amount: draft.amount,
      currency: draft.currency,
      date: draft.date,
      notes: draft.notes,
      splitOn,
      manual,
      amounts,
      selected,
    });
  }

  function toggleSplit() {
    setSplitOn((current) => {
      if (!current) {
        const next: Record<string, boolean> = {};
        persons.forEach((person) => {
          next[person] = selected[person] !== false;
        });
        setSelected(next);
      }
      return !current;
    });
  }

  function handleAddPerson() {
    if (addPerson(newPerson)) {
      setSelected((current) => ({ ...current, [newPerson.trim()]: true }));
      setNewPerson("");
    }
  }

  function chooseManual(next: boolean) {
    if (next && !manual) setAmounts(seedEqualAmounts(parsedAmount, activePeople));
    setManual(next);
  }

  function saveEdit(close: boolean, quiet = false) {
    if (!editing) return false;
    const amount = parseFloat(draft.amount);
    if (!draft.desc.trim() || !amount || amount <= 0) return false;
    updateExpense(
      editing.id,
      {
        desc: draft.desc.trim(),
        cat: draft.cat,
        status: draft.status,
        amount,
        currency: draft.currency,
        date: draft.date,
        notes: draft.notes.trim(),
        split: splitFromForm({
          enabled: splitOn,
          manual,
          people: activePeople,
          total: amount,
          amounts,
          currency: draft.currency,
          rates: data.rates,
        }),
      },
      quiet,
    );
    baselineRef.current = formSnapshot();
    if (quiet) setSavedNote(true);
    if (close) setEditing(null);
    return true;
  }

  useEffect(() => {
    if (!editing) return;
    if (formSnapshot() === baselineRef.current) return;
    const timer = window.setTimeout(() => {
      saveEdit(false, true);
    }, 1000);
    return () => window.clearTimeout(timer);
    // Debounce reads the form values from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amounts, draft, editing, manual, selected, splitOn]);

  return (
    <div>
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`shrink-0 rounded-full border-[1.5px] px-2.5 py-1.5 text-xs font-semibold ${
              filter === item.id
                ? "border-primary bg-primary text-white"
                : "border-[#e0e0e0] bg-white text-muted-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-9 text-center text-muted-foreground">
          <div className="mb-2.5 text-4xl">🦘</div>
          <p className="text-sm">
            Sem despesas aqui.
            <br />
            Adiciona a primeira!
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((expense) => {
            const cat = CATEGORIES[expense.cat as keyof typeof CATEGORIES] ?? CATEGORIES.outros;
            const paid = expense.status === "paid";
            return (
              <div
                key={expense.id}
                className="flex cursor-pointer items-start gap-2.5 rounded-[14px] bg-card px-3 py-2.5 shadow-[0_2px_12px_rgba(0,0,0,0.10)]"
                onClick={() => openEdit(expense)}
              >
                <div
                  className="mt-0.5 flex size-[38px] shrink-0 items-center justify-center rounded-[11px] text-[19px]"
                  style={{ background: cat.color }}
                >
                  {cat.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {expense.desc}
                    {expense.split ? (
                      <span className="ml-1 rounded-lg bg-[#e3f2fd] px-1.5 py-0.5 text-[10px] font-semibold text-[#1565c0]">
                        {isManualSplit(expense.split)
                          ? "à mão"
                          : `👥 ${expense.split.persons.length} pessoas`}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {cat.name} · {formatDate(expense.date)}
                  </p>
                  {expense.notes ? (
                    <p className="text-[11px] text-muted-foreground italic">{expense.notes}</p>
                  ) : null}
                  {expense.split ? (
                    <p className="mt-0.5 text-[11px] text-[#1565c0]">{splitSummary(expense.split)}</p>
                  ) : null}
                  {joaoShareLabel(expense, data.rates) ? (
                    <p className="mt-0.5 text-[11px] font-semibold text-[#1a6b4a]">
                      João paga {joaoShareLabel(expense, data.rates)}
                    </p>
                  ) : null}
                  {expense.attachments?.length ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      📎 {expense.attachments.length} ficheiro
                      {expense.attachments.length !== 1 ? "s" : ""}
                    </p>
                  ) : null}
                  <span
                    className={`mt-1 inline-block rounded-lg px-1.5 py-0.5 text-[10px] font-bold ${
                      paid ? "bg-[#e8f5e9] text-[#1a6b4a]" : "bg-[#fff3e0] text-[#e67e22]"
                    }`}
                  >
                    {paid ? "✓ Pago" : "⏳ Previsão"}
                  </span>
                  <span className="ml-1.5 text-[10px] text-[#bbb]">✏️ editar</span>
                </div>
                <div className="shrink-0 text-right">
                  {expense.currency !== "EUR" ? (
                    <p className="text-xs text-muted-foreground">
                      {formatOriginal(expense.amount, expense.currency)}
                    </p>
                  ) : null}
                  <p className={`text-sm font-bold ${paid ? "text-[#1a6b4a]" : "text-[#e67e22]"}`}>
                    {formatEUR(expense.eur)}
                  </p>
                </div>
                <button
                  type="button"
                  className="px-1 text-lg text-[#ccc]"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (confirm("Apagar esta despesa?")) deleteExpense(expense.id);
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (open) return;
          if (formSnapshot() !== baselineRef.current) saveEdit(false, true);
          setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>✏️ Editar Despesa</DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5">
            <Field label="Descrição">
              <Input
                value={draft.desc}
                onChange={(event) => setDraft({ ...draft, desc: event.target.value })}
                className="h-10 bg-[#fafafa]"
              />
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Categoria">
                <SelectField
                  value={draft.cat}
                  onChange={(event) => setDraft({ ...draft, cat: event.target.value })}
                >
                  {Object.entries(CATEGORIES).map(([id, item]) => (
                    <option key={id} value={id}>
                      {item.icon} {item.name}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label="Estado">
                <SelectField
                  value={draft.status}
                  onChange={(event) =>
                    setDraft({ ...draft, status: event.target.value as ExpenseStatus })
                  }
                >
                  <option value="forecast">⏳ Previsão</option>
                  <option value="paid">✓ Pago</option>
                </SelectField>
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Valor total">
                <Input
                  type="number"
                  step="0.01"
                  value={draft.amount}
                  onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
                  className="h-10 bg-[#fafafa]"
                />
              </Field>
              <Field label="Moeda">
                <SelectField
                  value={draft.currency}
                  onChange={(event) =>
                    setDraft({ ...draft, currency: event.target.value as Currency })
                  }
                >
                  {CURRENCIES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label="Data">
                <Input
                  type="date"
                  value={draft.date}
                  onChange={(event) => setDraft({ ...draft, date: event.target.value })}
                  className="h-10 bg-[#fafafa]"
                />
              </Field>
            </div>
            <Field label="Notas (opcional)">
              <Input
                value={draft.notes}
                onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                className="h-10 bg-[#fafafa]"
              />
            </Field>

            <AttachmentPicker
              attachments={editingLive?.attachments}
              pendingNames={pendingNames}
              onPick={(files) => {
                if (!editing) return;
                setPendingNames(files.map((file) => file.name));
                void addExpenseFiles(editing.id, files).finally(() => setPendingNames([]));
              }}
              onOpen={setViewing}
              onRemove={(attachment) => {
                if (editing) void removeExpenseFile(editing.id, attachment.id);
              }}
            />

            <div className="rounded-[14px] border border-[#eee] bg-[#fafafa] px-3 py-2.5">
              <p className="mb-2 text-[11px] font-bold tracking-[0.07em] text-muted-foreground uppercase">
                Divisão de Custos
              </p>
              <SplitEditor
                people={persons}
                selected={selected}
                onTogglePerson={(person) =>
                  setSelected((current) => ({ ...current, [person]: current[person] === false }))
                }
                total={parsedAmount}
                currency={draft.currency}
                rates={data.rates}
                manual={manual}
                onManual={chooseManual}
                amounts={amounts}
                onAmount={(person, value) =>
                  setAmounts((current) => ({ ...current, [person]: value }))
                }
                newPerson={newPerson}
                onNewPerson={setNewPerson}
                onAddPerson={handleAddPerson}
                splitOn={splitOn}
                onToggleSplit={toggleSplit}
              />
            </div>

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <p className="text-[11px] text-muted-foreground">{savedNote ? "Guardado" : "Guarda sozinho"}</p>
              <Button className="h-11 px-5" onClick={() => saveEdit(true)}>
                ✓ Fechar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <AttachmentViewer
        key={viewing?.id ?? "none"}
        attachment={viewing}
        onClose={() => setViewing(null)}
      />
    </div>
  );
}
