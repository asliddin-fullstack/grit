import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { aegis, useAegis } from "@/lib/aegis/store";
import { ATTR_META, type Book } from "@/lib/aegis/types";
import defaultBook from "@/assets/default-book.png";
import { ViewToggle, useViewMode } from "@/components/aegis/ViewToggle";
import { BookEditDialog } from "@/components/aegis/BookEditDialog";
import { AddBookDialog } from "@/components/aegis/AddBookDialog";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { SortableItem } from "@/components/aegis/Sortable";

export const Route = createFileRoute("/_authenticated/library")({
  head: () => ({
    meta: [
      { title: "Library — AEGIS.OS" },
      { name: "description", content: "Page-tracked INT XP from books and tomes." },
    ],
  }),
  component: LibraryPage,
});

const MAX_COVER_BYTES = 500_000;

async function fileToCompressedDataUrl(file: File, maxSize = 320, quality = 0.75): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

// Re-export kept for compatibility with other modules
export function StubPage({ title, tagline }: { title: string; tagline: string }) {
  return (
    <div className="p-10 max-w-3xl">
      <h1 className="font-display text-3xl text-white tracking-wider">{title}</h1>
      <p className="text-sm text-stone-500 mt-2 italic">{tagline}</p>
    </div>
  );
}

function LibraryPage() {
  const state = useAegis();
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useViewMode("aegis.library.view", "grid");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const library = [...state.library].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = library.map((b) => b.id);
    const oldIdx = ids.indexOf(String(active.id));
    const newIdx = ids.indexOf(String(over.id));
    if (oldIdx < 0 || newIdx < 0) return;
    aegis.reorderBooks(arrayMove(ids, oldIdx, newIdx));
  }

  const listCls =
    view === "grid"
      ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 auto-rows-fr"
      : "flex flex-col gap-3";

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-6 max-w-7xl">
      <header className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-3xl text-white tracking-wider">Library</h1>
          <p className="text-sm text-stone-500 mt-1 italic">
            1 page = 1 XP · finish a tome to earn a trophy.
          </p>
        </div>
        <button
          onClick={() => setAdding(true)}
          className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded transition-colors"
        >
          + Add Tome
        </button>
      </header>

      <section className="flex flex-col gap-3 min-w-0">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm uppercase tracking-widest text-stone-400">
            Shelves — {library.length}
          </h2>
          <ViewToggle mode={view} onChange={setView} />
        </div>
        {library.length === 0 ? (
          <p className="text-sm text-stone-500 italic">
            The shelves are empty. Add a tome to begin.
          </p>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={library.map((b) => b.id)}
              strategy={view === "grid" ? rectSortingStrategy : verticalListSortingStrategy}
            >
              <div className={listCls}>
                {library.map((b) => (
                  <SortableItem key={b.id} id={b.id}>
                    {({ listeners, attributes }) => (
                      <div
                        {...attributes}
                        {...listeners}
                        className={`touch-none cursor-grab active:cursor-grabbing select-none ${view === "grid" ? "h-full" : ""}`}
                      >
                        <BookCard book={b} variant={view} onEdit={() => setEditingBook(b)} />
                      </div>
                    )}
                  </SortableItem>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </section>

      <AddBookDialog open={adding} onOpenChange={setAdding} />
      <BookEditDialog
        book={editingBook}
        open={!!editingBook}
        onOpenChange={(o) => !o && setEditingBook(null)}
      />
    </div>
  );
}

function BookCard({
  book,
  variant,
  onEdit,
}: {
  book: Book;
  variant: "list" | "grid";
  onEdit: () => void;
}) {
  const [pages, setPages] = useState(10);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const pct = book.totalPages > 0 ? (book.pagesRead / book.totalPages) * 100 : 0;
  const done = book.pagesRead >= book.totalPages && book.totalPages > 0;
  const meta = ATTR_META[book.attribute];
  const isList = variant === "list";

  async function onChangeCover(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const url = await fileToCompressedDataUrl(f);
      aegis.updateBook(book.id, { coverUrl: url });
    } catch {
      /* ignore */
    }
  }

  return (
    <div
      className={`bg-dota-panel metallic-bevel rounded p-5 flex gap-4 flex-row ${
        isList ? "" : "h-full"
      }`}
    >
      <div className="shrink-0 flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => coverInputRef.current?.click()}
          className="block rounded overflow-hidden border border-dota-border hover:border-dota-gold/60 transition-colors bg-dota-bg/60"
          style={{ width: "4rem", height: "5.5rem" }}
          title="Change cover"
          aria-label="Change cover"
        >
          <img
            src={book.coverUrl || defaultBook}
            alt={`${book.title} cover`}
            loading="lazy"
            className="size-full object-cover"
          />
        </button>
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onChangeCover}
        />
        <span className="text-[9px] uppercase tracking-widest text-stone-600">cover</span>
      </div>

      <div className="flex-1 min-w-0 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3
              className={`font-display text-white text-base ${isList ? "truncate" : "line-clamp-2"}`}
            >
              {book.title}
            </h3>
            {book.author ? <p className="text-xs text-stone-500 truncate">{book.author}</p> : null}
            {book.url && isSafeUrl(book.url) ? (
              <a
                href={book.url}
                target="_blank"
                rel="noreferrer"
                className="inline-block mt-1 text-[10px] uppercase tracking-widest text-dota-gold hover:underline"
              >
                ↗ Open link
              </a>
            ) : null}
          </div>
          <div className="flex gap-1 shrink-0">
            <button
              onClick={onEdit}
              className="aegis-icon-btn aegis-icon-btn-hover"
              aria-label="Edit book"
              title="Edit"
            >
              ✎
            </button>
            <button
              onClick={() => aegis.deleteBook(book.id)}
              className="aegis-icon-btn aegis-icon-btn-hover aegis-icon-btn-danger"
              aria-label="Delete book"
              title="Delete"
            >
              ✕
            </button>
          </div>
        </div>

        <div className={`h-2 bg-stone-800 rounded-full overflow-hidden ${isList ? "" : "mt-auto"}`}>
          <div
            className="h-full transition-all"
            style={{ width: `${pct}%`, background: meta.color, boxShadow: `0 0 8px ${meta.color}` }}
          />
        </div>
        <p className="text-xs text-stone-400 flex justify-between">
          <span>
            {book.pagesRead} / {book.totalPages} pages
            {(book.xpPerPage ?? 1) !== 1 ? (
              <span className="text-stone-500"> · {book.xpPerPage} XP/page</span>
            ) : null}
          </span>
          <span style={{ color: meta.color }}>{meta.label}</span>
        </p>

        {done ? (
          <p className="text-xs text-dota-gold font-display uppercase tracking-widest text-center py-2 border border-dota-gold/30 rounded">
            ★ Tome Finished
          </p>
        ) : (
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={pages}
              onChange={(e) => setPages(Math.max(1, Number(e.target.value)))}
              className="bg-dota-bg border border-dota-border rounded px-2 py-1.5 text-sm w-20 focus:outline-none focus:border-dota-gold"
            />
            <button
              onClick={() => aegis.logPages(book.id, pages)}
              className="flex-1 text-[11px] uppercase tracking-widest font-display bg-dota-gold/10 hover:bg-dota-gold/20 border border-dota-gold/40 text-dota-gold rounded transition-colors"
            >
              + Log Pages
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
