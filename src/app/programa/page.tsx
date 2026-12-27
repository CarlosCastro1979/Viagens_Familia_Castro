"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CardBlock } from "@/components/field";
import { Button } from "@/components/ui/button";
import { fileUrl, programFileId } from "@/lib/files";
import { formatDate } from "@/lib/format";
import { daysForDate, programAsset, uniqueProgramDates } from "@/lib/program";
import { useStore } from "@/lib/store";

export default function ProgramPage() {
  const { trip, saveTripProgram, showToast } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const program = trip?.program;
  const dates = useMemo(() => uniqueProgramDates(program?.days ?? []), [program]);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const fallbackDate = !dates.length
    ? ""
    : dates.includes(today)
      ? today
      : today < dates[0]
        ? dates[0]
        : dates[dates.length - 1];
  const [selected, setSelected] = useState("");
  const activeDate = selected && dates.includes(selected) ? selected : fallbackDate;
  const [uploadedPdf, setUploadedPdf] = useState<string | null>(null);
  const [gallery, setGallery] = useState<string | null>(null);
  const pdfUrl = uploadedPdf || (program?.pdfPath ? programAsset(program.pdfPath) : null);

  useEffect(() => {
    let objectUrl: string | null = null;
    if (!trip) return;
    void fileUrl(programFileId(trip.id)).then((url) => {
      if (!url) return;
      objectUrl = url;
      setUploadedPdf(url);
    });
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [trip]);

  if (!trip) {
    return (
      <CardBlock className="py-6 text-center">
        <div className="mb-2 text-4xl">🗺️</div>
        <p className="text-sm text-muted-foreground">Selecciona primeiro uma viagem</p>
      </CardBlock>
    );
  }

  const dayCards = activeDate ? daysForDate(program?.days ?? [], activeDate) : [];

  return (
    <div>
      <CardBlock title="Programa da viagem">
        <p className="text-[13px] font-semibold">{program?.title || "Ainda sem programa"}</p>
        <p className="mt-0.5 text-[12px] text-muted-foreground">
          {program?.rangeLabel || "Carrega o PDF do guião para o ver dia a dia."}
        </p>
        {program?.fileName ? (
          <p className="mt-1 text-[11px] text-muted-foreground">{program.fileName}</p>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void saveTripProgram(file);
          }}
        />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button className="h-11" onClick={() => inputRef.current?.click()}>
            📄 Carregar PDF
          </Button>
          {pdfUrl ? (
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center rounded-lg bg-secondary text-sm font-medium"
            >
              Abrir PDF
            </a>
          ) : (
            <Button
              variant="secondary"
              className="h-11"
              onClick={() => showToast("O PDF original fica neste telemóvel depois do upload.")}
            >
              Abrir PDF
            </Button>
          )}
        </div>
      </CardBlock>

      {dates.length ? (
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {dates.map((date) => (
            <button
              key={date}
              type="button"
              onClick={() => setSelected(date)}
              className={`shrink-0 rounded-full border-[1.5px] px-2.5 py-1.5 text-xs font-semibold ${
                activeDate === date
                  ? "border-primary bg-primary text-white"
                  : "border-[#e0e0e0] bg-white text-muted-foreground"
              }`}
            >
              {formatDate(date).slice(0, 5)}
            </button>
          ))}
        </div>
      ) : null}

      {dayCards.map((day) => (
        <CardBlock key={`${day.start}-${day.title}`} title={day.label}>
          <p className="text-[15px] font-bold">{day.title}</p>
          {day.who ? (
            <p className="mt-1 text-[11px] font-semibold text-[#1a6b4a]">{day.who}</p>
          ) : null}
          <pre className="mt-2 whitespace-pre-wrap font-sans text-[13px] leading-5 text-[#333]">
            {day.body}
          </pre>
        </CardBlock>
      ))}

      {program?.stays?.length ? (
        <CardBlock title="Dormidas">
          <div className="space-y-2">
            {program.stays.map((stay) => (
              <div key={`${stay.night}-${stay.place}`} className="border-b border-[#f0f0f0] pb-2 last:border-0">
                <p className="text-[13px] font-semibold">
                  {stay.night} · {stay.who}
                </p>
                <p className="text-[12px] text-muted-foreground">{stay.place}</p>
                <p className="text-[11px] text-muted-foreground">
                  {stay.cost} · {stay.status}
                </p>
              </div>
            ))}
          </div>
        </CardBlock>
      ) : null}

      {program?.gallery?.length ? (
        <CardBlock title="Reservas no programa">
          <div className="space-y-2">
            {program.gallery.map((item) => (
              <button
                key={item.src}
                type="button"
                className="block w-full overflow-hidden rounded-xl"
                onClick={() => setGallery(programAsset(item.src))}
              >
                <img src={programAsset(item.src)} alt={item.label} className="w-full" />
                <p className="bg-[#fafafa] px-2 py-1.5 text-left text-[12px] font-medium">{item.label}</p>
              </button>
            ))}
          </div>
        </CardBlock>
      ) : null}

      {gallery ? (
        <button
          type="button"
          className="fixed inset-0 z-50 bg-black/80 p-3"
          onClick={() => setGallery(null)}
        >
          <img src={gallery} alt="Reserva" className="mx-auto max-h-full max-w-full object-contain" />
        </button>
      ) : null}
    </div>
  );
}
