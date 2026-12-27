"use client";

import { useMemo, useState } from "react";
import { AttachmentPicker } from "@/components/attachment-picker";
import { CardBlock, Field, SelectField } from "@/components/field";
import { SplitEditor } from "@/components/split-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATEGORIES, CURRENCIES } from "@/lib/categories";
import { formatEUR, todayISO } from "@/lib/format";
import { seedEqualAmounts, splitFromForm } from "@/lib/split";
import { useStore } from "@/lib/store";
import type { Currency, ExpenseStatus } from "@/lib/types";

export default function AddExpensePage() {
  const { trip, data, addExpense, addExpenseFiles, addPerson, showToast } = useStore();
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState("motorhome");
  const [status, setStatus] = useState<ExpenseStatus>("forecast");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>("EUR");
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [splitOn, setSplitOn] = useState(false);
  const [manual, setManual] = useState(false);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [newPerson, setNewPerson] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const persons = trip?.persons ?? [];
  const parsedAmount = parseFloat(amount) || 0;
  const activePeople = persons.filter((person) => selected[person] !== false);

  const rateNote = useMemo(() => {
    if (currency === "EUR") return "Moeda base EUR — sem conversão";
    const rate = data.rates[currency] || 1;
    return `Taxa: 1 ${currency} = € ${rate.toFixed(4)} | 100 ${currency} = ${formatEUR(100 * rate)}`;
  }, [currency, data.rates]);

  function toggleSplit() {
    setSplitOn((current) => {
      if (!current) {
        const next: Record<string, boolean> = {};
        persons.forEach((person) => {
          next[person] = true;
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

  function handleSubmit() {
    if (!trip) {
      showToast("Selecciona uma viagem");
      return;
    }
    if (!desc.trim()) {
      showToast("Adiciona uma descrição");
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      showToast("Valor inválido");
      return;
    }

    const split = splitFromForm({
      enabled: splitOn,
      manual,
      people: activePeople,
      total: parsedAmount,
      amounts,
      currency,
      rates: data.rates,
    });

    const expenseId = addExpense({
      desc: desc.trim(),
      cat,
      status,
      amount: parsedAmount,
      currency,
      date,
      notes: notes.trim(),
      split,
    });
    if (expenseId && pendingFiles.length) void addExpenseFiles(expenseId, pendingFiles);
    setDesc("");
    setAmount("");
    setNotes("");
    setDate(todayISO());
    setSplitOn(false);
    setManual(false);
    setAmounts({});
    setSelected({});
    setPendingFiles([]);
  }

  function chooseManual(next: boolean) {
    if (next) setAmounts(seedEqualAmounts(parsedAmount, activePeople));
    setManual(next);
  }

  if (!trip) {
    return (
      <CardBlock className="py-6 text-center">
        <div className="mb-2 text-4xl">✈️</div>
        <p className="text-sm text-muted-foreground">
          Selecciona primeiro uma viagem no separador Viagens
        </p>
      </CardBlock>
    );
  }

  return (
    <div>
      <CardBlock title="Nova Despesa">
        <div className="space-y-2.5">
          <Field label="Descrição">
            <Input
              value={desc}
              onChange={(event) => setDesc(event.target.value)}
              placeholder="ex: Motorhome Apollo 6 berth"
              className="h-10 bg-[#fafafa] text-[15px]"
            />
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Categoria">
              <SelectField value={cat} onChange={(event) => setCat(event.target.value)}>
                {Object.entries(CATEGORIES).map(([id, item]) => (
                  <option key={id} value={id}>
                    {item.icon} {item.name}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label="Estado">
              <SelectField
                value={status}
                onChange={(event) => setStatus(event.target.value as ExpenseStatus)}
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
                min="0"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                className="h-10 bg-[#fafafa] text-[15px]"
              />
            </Field>
            <Field label="Moeda">
              <SelectField
                value={currency}
                onChange={(event) => setCurrency(event.target.value as Currency)}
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
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="h-10 bg-[#fafafa] text-[15px]"
              />
            </Field>
          </div>
          <p className="rounded-lg bg-[#f5f5f5] px-2.5 py-2 text-[11px] text-muted-foreground">
            {rateNote}
          </p>
          <Field label="Notas (opcional)">
            <Input
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="ex: Reserva confirmada"
              className="h-10 bg-[#fafafa] text-[15px]"
            />
          </Field>
          <AttachmentPicker
            pendingNames={pendingFiles.map((file) => file.name)}
            onPick={(files) => setPendingFiles((current) => [...current, ...files])}
          />
        </div>
      </CardBlock>

      <CardBlock title="Divisão de Custos">
        <SplitEditor
          people={persons}
          selected={selected}
          onTogglePerson={(person) =>
            setSelected((current) => ({ ...current, [person]: current[person] === false }))
          }
          total={parsedAmount}
          currency={currency}
          rates={data.rates}
          manual={manual}
          onManual={chooseManual}
          amounts={amounts}
          onAmount={(person, value) => setAmounts((current) => ({ ...current, [person]: value }))}
          newPerson={newPerson}
          onNewPerson={setNewPerson}
          onAddPerson={handleAddPerson}
          splitOn={splitOn}
          onToggleSplit={toggleSplit}
        />
      </CardBlock>

      <Button className="h-12 w-full rounded-xl text-[15px]" onClick={handleSubmit}>
        Adicionar Despesa
      </Button>
    </div>
  );
}
