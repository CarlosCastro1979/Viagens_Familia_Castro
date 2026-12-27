"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fileUrl } from "@/lib/files";
import type { Attachment } from "@/lib/types";

export function AttachmentViewer({
  attachment,
  onClose,
}: {
  attachment: Attachment | null;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState<{ id: string; url: string | null } | null>(null);
  const url = attachment && loaded?.id === attachment.id ? loaded.url : null;
  const loading = attachment != null && loaded?.id !== attachment.id;

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!attachment) return;
    void fileUrl(attachment.id, attachment.dataUrl).then((next) => {
      if (!active) {
        if (next && next.startsWith("blob:")) URL.revokeObjectURL(next);
        return;
      }
      objectUrl = next && next.startsWith("blob:") ? next : null;
      setLoaded({ id: attachment.id, url: next });
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment]);

  return (
    <Dialog open={!!attachment} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{attachment?.name || "Ficheiro"}</DialogTitle>
        </DialogHeader>
        {!attachment ? null : loading ? (
          <p className="text-sm text-muted-foreground">A abrir o ficheiro…</p>
        ) : !url ? (
          <p className="text-sm text-muted-foreground">
            Este ficheiro está noutro telemóvel. Abre-o no aparelho onde o juntaste, ou volta a
            anexar aqui.
          </p>
        ) : attachment.mime.startsWith("image/") ? (
          <img src={url} alt={attachment.name} className="w-full rounded-lg" />
        ) : (
          <iframe title={attachment.name} src={url} className="h-[70vh] w-full rounded-lg bg-white" />
        )}
        {url ? (
          <a
            href={url}
            download={attachment?.name}
            target="_blank"
            rel="noreferrer"
            className="text-center text-[13px] font-semibold text-primary"
          >
            Abrir / descarregar
          </a>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
