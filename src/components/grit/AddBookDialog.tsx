import { useEffect, useState } from "react";
import { grit } from "@/lib/grit/store";
import type { Attribute } from "@/lib/grit/types";
import { onOpenDialog } from "@/lib/grit/ui-events";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { clampInt } from "@/lib/num";
import { isSafeUrl } from "@/lib/url";
import { useT } from "@/lib/i18n/react";
import { AttributePicker, DialogButtons, Field, INPUT } from "./FormBits";

export function AddBookDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useT();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState(300);
  const [attribute, setAttribute] = useState<Attribute>("int");
  const [coverUrl, setCoverUrl] = useState("");
  const [bookUrl, setBookUrl] = useState("");
  const [xpPerPage, setXpPerPage] = useState(1);
  const [coverBroken, setCoverBroken] = useState(false);

  function reset() {
    setTitle("");
    setAuthor("");
    setPages(300);
    setAttribute("int");
    setCoverUrl("");
    setBookUrl("");
    setXpPerPage(1);
    setCoverBroken(false);
  }
  function close() {
    reset();
    onOpenChange(false);
  }

  useEffect(() => onOpenDialog("tome", () => onOpenChange(true)), [onOpenChange]);

  const cover = coverUrl.trim();
  const showCover = cover && isSafeUrl(cover) && !coverBroken;
  const totalXp = Math.round(pages * Math.max(0, xpPerPage));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="bg-grit-panel border-grit-border sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-grit-gold text-sm">
            {t("dlg.addTome")}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || pages <= 0) return;
            grit.addBook({
              title: title.trim(),
              author: author.trim() || undefined,
              totalPages: pages,
              attribute,
              coverUrl: cover || undefined,
              url: bookUrl.trim() && isSafeUrl(bookUrl.trim()) ? bookUrl.trim() : undefined,
              xpPerPage: Math.max(0, xpPerPage),
            });
            close();
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex gap-4">
            {/* Cover preview: the image once a working address is pasted, otherwise a plain spine. */}
            <div
              aria-hidden
              className="hidden sm:grid shrink-0 w-24 h-36 rounded border border-grit-border bg-grit-bg overflow-hidden place-items-center text-center p-2 shadow-lg"
            >
              {showCover ? (
                <img
                  src={cover}
                  alt=""
                  className="size-full object-cover"
                  onError={() => setCoverBroken(true)}
                />
              ) : (
                <span className="font-display text-xs leading-snug text-grit-gold/80 break-words line-clamp-5">
                  {title.trim() || "📖"}
                </span>
              )}
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-3">
              <Field label={t("dlg.bookTitle")}>
                <input
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("dlg.bookTitlePh")}
                  className={INPUT}
                />
              </Field>
              <Field label={t("dlg.author")}>
                <input
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder={t("dlg.authorPh")}
                  className={INPUT}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={t("dlg.totalPages")}>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={pages}
                onChange={(e) => setPages(clampInt(e.target.value, 1, 100000, 1))}
                className={INPUT}
              />
            </Field>
            <Field label={t("dlg.xpPerPage")} hint={t("dlg.bookReward", { xp: totalXp })}>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.1"
                value={xpPerPage}
                onChange={(e) => setXpPerPage(Math.max(0, Number(e.target.value)))}
                className={INPUT}
              />
            </Field>
          </div>

          <AttributePicker label={t("dlg.bookAttr")} value={attribute} onChange={setAttribute} />

          <details className="group rounded border border-grit-border/70 px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-stone-300 select-none">
              {t("dlg.more")}
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <Field label={t("dlg.cover")}>
                <input
                  value={coverUrl}
                  onChange={(e) => {
                    setCoverUrl(e.target.value);
                    setCoverBroken(false);
                  }}
                  placeholder={t("dlg.coverPh")}
                  className={INPUT}
                />
              </Field>
              <Field label={t("dlg.link")}>
                <input
                  value={bookUrl}
                  onChange={(e) => setBookUrl(e.target.value)}
                  placeholder={t("dlg.linkPh")}
                  className={INPUT}
                />
              </Field>
            </div>
          </details>

          <DialogButtons
            onCancel={close}
            cancel={t("common.cancel")}
            submit={t("dlg.addBook")}
            disabled={!title.trim()}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
