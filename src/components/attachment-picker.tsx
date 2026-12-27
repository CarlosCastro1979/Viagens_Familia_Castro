"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import type { Attachment } from "@/lib/types";

export function AttachmentPicker({
  attachments,
  pendingNames,
  onPick,
  onOpen,
  onRemove,
}: {
  attachments?: Attachment[];
  pendingNames?: string[];
  onPick: (files: File[]) => void;
  onOpen?: (attachment: Attachment) => void;
  onRemove?: (attachment: Attachment) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="rounded-[14px] border border-[#eee] bg-[#fafafa] px-3 py-2.5">
      <p className="mb-2 text-[11px] font-bold tracking-[0.07em] text-muted-foreground uppercase">
        Fotos e reservas
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) onPick(files);
        }}
      />
      <Button
        type="button"
        variant="secondary"
        className="h-10 w-full"
        onClick={() => inputRef.current?.click()}
      >
        📎 Juntar foto ou PDF
      </Button>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        A reserva do hotel, o bilhete ou o comprovativo ficam nesta despesa.
      </p>
      {(attachments?.length || pendingNames?.length) ? (
        <div className="mt-2 space-y-1.5">
          {attachments?.map((attachment) => (
            <div
              key={attachment.id}
              className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-[12px]"
            >
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left font-medium text-primary"
                onClick={() => onOpen?.(attachment)}
              >
                {attachment.mime.startsWith("image/") ? "🖼️" : "📄"} {attachment.name}
              </button>
              {onRemove ? (
                <button
                  type="button"
                  className="text-base text-[#ccc]"
                  onClick={() => onRemove(attachment)}
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
          {pendingNames?.map((name) => (
            <p key={name} className="truncate text-[12px] text-muted-foreground">
              📎 {name} · a guardar…
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
