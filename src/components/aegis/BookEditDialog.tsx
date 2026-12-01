import { useEffect, useState } from "react";
import { aegis } from "@/lib/aegis/store";
import { ATTRIBUTES, ATTR_META, type Attribute, type Book } from "@/lib/aegis/types";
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

function isSafeUrl(url: string): boolean {
  try {
    const p = new URL(url);
    return p.protocol === "https:" || p.protocol === "http:";
  } catch {
    return false;
  }
}

export function BookEditDialog({
  book,
  open,
  onOpenChange,
}: {
  book: Book | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [totalPages, setTotalPages] = useState(300);
  const [pagesRead, setPagesRead] = useState(0);
  const [attribute, setAttribute] = useState<Attribute>("int");
  const [coverUrl, setCoverUrl] = useState("");
  const [url, setUrl] = useState("");
  const [xpPerPage, setXpPerPage] = useState(1);

  useEffect(() => {
    if (!book) return;
    setTitle(book.title);
    setAuthor(book.author ?? "");
    setTotalPages(book.totalPages);
    setPagesRead(book.pagesRead);
    setAttribute(book.attribute);
    setCoverUrl(book.coverUrl ?? "");
    setUrl(book.url ?? "");
    setXpPerPage(book.xpPerPage ?? 1);
  }, [book, open]);

  if (!book) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-dota-panel border-dota-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-dota-gold text-sm">
            Edit Tome
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || totalPages <= 0) return;
            const safeLink = url.trim() && isSafeUrl(url.trim()) ? url.trim() : undefined;
            const cleanCover = coverUrl.trim() || undefined;
            const clampedRead = Math.max(0, Math.min(totalPages, pagesRead));
            aegis.updateBook(book.id, {
              title: title.trim(),
              author: author.trim() || undefined,
              totalPages,
              pagesRead: clampedRead,
              attribute,
              coverUrl: cleanCover,
              url: safeLink,
              xpPerPage: Math.max(0, xpPerPage),
            });

            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">Title</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">Author</span>
            <input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-widest text-stone-500">
                Total pages
              </span>
              <input
                type="number"
                min={1}
                value={totalPages}
                onChange={(e) => setTotalPages(Math.max(1, Number(e.target.value)))}
                className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-widest text-stone-500">
                Pages read
              </span>
              <input
                type="number"
                min={0}
                value={pagesRead}
                onChange={(e) => setPagesRead(Math.max(0, Number(e.target.value)))}
                className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">
              XP per page
            </span>
            <input
              type="number"
              min={0}
              step="0.1"
              value={xpPerPage}
              onChange={(e) => setXpPerPage(Math.max(0, Number(e.target.value)))}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">Attribute</span>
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
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">Cover URL</span>
            <input
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://…"
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">Book link</span>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <DialogFooter>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-3 py-2 text-xs uppercase tracking-widest text-stone-400 hover:text-stone-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
            >
              Save
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
