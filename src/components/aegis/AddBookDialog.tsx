import { useEffect, useState } from "react";
import { aegis } from "@/lib/aegis/store";
import { ATTRIBUTES, ATTR_META, type Attribute } from "@/lib/aegis/types";
import { onOpenDialog } from "@/lib/aegis/ui-events";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { clampInt } from "@/lib/num";
import { isSafeUrl } from "@/lib/url";
import { useT } from "@/lib/i18n/react";

export function AddBookDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t: tr } = useT();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState(300);
  const [attribute, setAttribute] = useState<Attribute>("int");
  const [coverUrl, setCoverUrl] = useState("");
  const [bookUrl, setBookUrl] = useState("");
  const [xpPerPage, setXpPerPage] = useState(1);

  function reset() {
    setTitle("");
    setAuthor("");
    setPages(300);
    setCoverUrl("");
    setBookUrl("");
    setXpPerPage(1);
  }

  useEffect(() => onOpenDialog("tome", () => onOpenChange(true)), [onOpenChange]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="bg-dota-panel border-dota-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-dota-gold text-sm">
            {tr("dlg.addTome")}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || pages <= 0) return;
            aegis.addBook({
              title: title.trim(),
              author: author.trim() || undefined,
              totalPages: pages,
              attribute,
              coverUrl: coverUrl.trim() || undefined,
              url: bookUrl.trim() && isSafeUrl(bookUrl.trim()) ? bookUrl.trim() : undefined,
              xpPerPage: Math.max(0, xpPerPage),
            });
            reset();
            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={tr("dlg.title")}
            className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
          />
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder={tr("dlg.authorOpt")}
            className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min={1}
              value={pages}
              onChange={(e) => setPages(clampInt(e.target.value, 1, 100000, 1))}
              placeholder={tr("dlg.pages")}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
            />
            <Select value={attribute} onValueChange={(v) => setAttribute(v as Attribute)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ATTRIBUTES.map((a) => (
                  <SelectItem key={a} value={a}>
                    {ATTR_META[a].full}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-widest text-stone-400">
                {tr("dlg.xpPerPage")}
              </span>
              <input
                type="number"
                min={0}
                step="0.1"
                value={xpPerPage}
                onChange={(e) => setXpPerPage(Math.max(0, Number(e.target.value)))}
                className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
              />
            </label>
            <div />
          </div>
          <input
            value={coverUrl}
            onChange={(e) => setCoverUrl(e.target.value)}
            placeholder={tr("dlg.coverOpt")}
            className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
          />
          <input
            value={bookUrl}
            onChange={(e) => setBookUrl(e.target.value)}
            placeholder={tr("dlg.linkOpt")}
            className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
          />
          <DialogFooter>
            <button
              type="button"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
              className="px-3 py-2 text-xs uppercase tracking-widest text-stone-400 hover:text-stone-200"
            >
              {tr("common.cancel")}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
            >
              {tr("dlg.shelve")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
