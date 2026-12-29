"use client";
import { Cloud, CloudOff, Copy, Download, Ellipsis, FolderInput, Pencil, Plus, RotateCw, Search, Trash2, Upload } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/tools/notes/sheet";
import { Button } from "@/components/ui/button";
import { LensLoader } from "@/components/ui/lens-loader";
import { boardText, bounds, COLORS, newBoard, newId, newSpace, template, TEMPLATES, type Board, type Color, type Space, type TemplateId } from "@/lib/boards/model";
import { useAuth } from "@/lib/client/auth";
import { BoardsDb, exportBoards, importBoards, lastEdit } from "@/lib/client/boards-db";
import { cn } from "@/lib/utils/cn";
import { Canvas } from "./canvas";
import { saveBlob } from "./files";
import { BoardsIntro } from "./intro";
import { useDrive } from "./use-drive";

/** Signed out: what it is and how to start. Signed in: the person's boards. */
export function Boards() {
  const { user, loading } = useAuth();
  if (loading) return <LensLoader className="mx-auto my-40" />;
  return user ? <Mine key={user.uid} uid={user.uid} /> : <BoardsIntro />;
}

const byColor = (c: Color) => cn("bd-dot h-2.5 w-2.5 shrink-0 rounded-full", `bd-${c}`, c === "plain" && "!bg-ink-3");
const chip = (on: boolean) => cn("flex h-11 shrink-0 items-center gap-2 rounded-[14px] border px-4 text-sm font-medium transition-colors", on ? "border-ink bg-ink text-paper" : "border-line bg-surface text-ink hover:border-line-strong");

function Mine({ uid }: { uid: string }) {
  const router = useRouter();
  const openId = useSearchParams().get("b");
  const [db] = useState(() => new BoardsDb(uid));
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [failed, setFailed] = useState("");
  const [space, setSpace] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<{ t: "new" } | { t: "space"; edit: Space | null } | { t: "board"; id: string } | { t: "keep" } | null>(null);
  const drive = useDrive(db);
  const restore = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [b, s] = await Promise.all([db.boards(), db.spaces()]);
      setBoards(b);
      setSpaces(s);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "Couldn't open your boards.");
    }
  }, [db]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from this device
    void load();
    return db.onChange(() => void load());
  }, [db, load]);

  const live = useMemo(() => (boards ?? []).filter((b) => !b.deletedAt), [boards]);
  const liveSpaces = spaces.filter((s) => !s.deletedAt);
  const home = liveSpaces[0]?.id ?? "home";
  const spaceOf = (b: Board) => (liveSpaces.some((s) => s.id === b.spaceId) ? b.spaceId : home);
  const hay = q.trim().toLowerCase();
  const shown = live.filter((b) => (!space || spaceOf(b) === space) && (!hay || boardText(b).includes(hay)));
  const current = openId ? live.find((b) => b.id === openId) : undefined;
  const close = useCallback(() => setSheet(null), []);

  const save = async (b: Board) => {
    await db.putBoard(b).catch((e: Error) => toast.error(e.message));
    drive.changed();
  };
  const create = async (t: TemplateId) => {
    const b = newBoard(space ?? home, t === "blank" ? "New board" : TEMPLATES.find((x) => x.id === t)!.name, template(t));
    close();
    await save(b);
    await load();
    router.push(`/boards?b=${b.id}`);
  };
  const saveSpaces = async (s: Space[]) => {
    await db.putSpaces(s).catch((e: Error) => toast.error(e.message));
    drive.changed();
  };
  const bin = async (b: Board) => {
    close();
    await save({ ...b, deletedAt: Date.now(), u: Date.now() });
    toast(`“${b.name}” deleted`, { action: { label: "Undo", onClick: () => void save({ ...b, deletedAt: null, u: Date.now() }) } });
  };

  const chipFor = drive.available ? <DriveChip d={drive} onOpen={() => setSheet({ t: "keep" })} /> : null;
  const target = sheet?.t === "board" ? live.find((b) => b.id === sheet.id) : undefined;

  if (failed) return <p role="alert" className="wrap py-40 text-center text-ink">{failed}</p>;
  if (!boards) return <LensLoader className="mx-auto my-40" />;
  if (current) return <Canvas key={current.id} initial={current} db={db} drive={drive.drive} status={chipFor} onBack={() => router.push("/boards")} onSaved={drive.changed} />;

  return (
    <div className="wrap pb-16 pt-2 md:pt-8" data-testid="boards-home">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="me-auto text-[32px] font-medium leading-tight tracking-[-0.02em] text-ink sm:text-[40px]">Boards</h1>
        {chipFor}
        <Button size="lg" data-testid="new-board" onClick={() => setSheet({ t: "new" })}>
          <Plus className="h-5 w-5" /> New board
        </Button>
      </div>

      <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Spaces">
        <button type="button" aria-pressed={!space} onClick={() => setSpace(null)} className={chip(!space)}>
          All
        </button>
        {liveSpaces.map((s) => (
          <button key={s.id} type="button" aria-pressed={space === s.id} onClick={() => setSpace(s.id)} className={chip(space === s.id)}>
            <span className={byColor(s.color)} /> <span className="max-w-40 truncate">{s.name}</span>
          </button>
        ))}
        <button type="button" data-testid="new-space" onClick={() => setSheet({ t: "space", edit: null })} className={cn(chip(false), "border-dashed text-ink-2")}>
          <Plus className="h-4 w-4" /> Space
        </button>
        {space && (
          <button type="button" aria-label="Edit this space" onClick={() => setSheet({ t: "space", edit: liveSpaces.find((s) => s.id === space) ?? null })} className={cn(chip(false), "px-3")}>
            <Pencil className="h-4 w-4" />
          </button>
        )}
      </div>

      {live.length > 3 && (
        <label className="mt-4 flex h-12 items-center gap-3 rounded-[18px] border border-line bg-surface px-4">
          <Search className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.75} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search everything on your boards" aria-label="Search boards" className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3" />
        </label>
      )}

      {shown.length ? (
        <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
          {shown.map((b) => {
            const s = liveSpaces.find((x) => x.id === spaceOf(b));
            return (
              <li key={b.id} className="relative overflow-hidden rounded-[24px] border border-line bg-surface transition-colors hover:border-line-strong">
                <button type="button" onClick={() => router.push(`/boards?b=${b.id}`)} className="block w-full text-start active:scale-[0.99]" data-testid="board-tile">
                  <Mini b={b} />
                  <span className="block p-3.5 pe-12">
                    <span className="block truncate text-[15px] font-medium text-ink">{b.name || "Untitled"}</span>
                    <span className="mt-1 flex items-center gap-1.5 text-xs text-ink-2">
                      {s && <span className={byColor(s.color)} />}
                      <span className="truncate">{s?.name} · {when(lastEdit(b))}</span>
                    </span>
                  </span>
                </button>
                <button type="button" aria-label={`Options for ${b.name}`} onClick={() => setSheet({ t: "board", id: b.id })} className="absolute bottom-2 end-1.5 grid h-11 w-11 place-items-center rounded-[14px] text-ink-2 hover:text-ink">
                  <Ellipsis className="h-5 w-5" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : hay ? (
        <p className="mt-12 text-center text-ink-2">Nothing found for “{q}”.</p>
      ) : (
        <div className="mt-6">
          <p className="text-[15px] leading-6 text-ink-2">Pick a starting point. You can change everything later.</p>
          <Templates onPick={(t) => void create(t)} />
        </div>
      )}

      <button type="button" onClick={() => setSheet({ t: "keep" })} className="mt-8 text-start text-sm leading-6 text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
        Where are my boards saved?
      </button>

      <Sheet open={sheet?.t === "new"} onClose={close} title="New board">
        <h2 className="text-lg font-semibold text-ink">Start a board</h2>
        <Templates onPick={(t) => void create(t)} />
      </Sheet>
      <Sheet open={sheet?.t === "space"} onClose={close} title="Space">
        {sheet?.t === "space" && (
          <SpaceForm
            key={sheet.edit?.id ?? "new"}
            edit={sheet.edit}
            canDelete={liveSpaces.length > 1}
            onSave={(name, color) => {
              const s = sheet.edit ? { ...sheet.edit, name, color, u: Date.now() } : newSpace(name, color, spaces.length);
              void saveSpaces([s]);
              if (!sheet.edit) setSpace(s.id);
              close();
            }}
            onDelete={() => {
              const gone = sheet.edit!;
              void saveSpaces([{ ...gone, deletedAt: Date.now(), u: Date.now() }]);
              setSpace(null);
              close();
              toast(`“${gone.name}” deleted. Its boards moved to your first space.`, { action: { label: "Undo", onClick: () => void saveSpaces([{ ...gone, u: Date.now() }]) } });
            }}
          />
        )}
      </Sheet>
      <Sheet open={sheet?.t === "board"} onClose={close} title="Board options">
        {target && (
          <>
            <h2 className="truncate pe-10 text-lg font-semibold text-ink">{target.name}</h2>
            <p className="mb-2 mt-4 flex items-center gap-2 text-sm text-ink-2">
              <FolderInput className="h-4 w-4" /> Move to
            </p>
            <div className="flex flex-wrap gap-2">
              {liveSpaces.map((s) => (
                <button key={s.id} type="button" aria-pressed={spaceOf(target) === s.id} onClick={() => (void save({ ...target, spaceId: s.id, u: Date.now() }), close())} className={chip(spaceOf(target) === s.id)}>
                  <span className={byColor(s.color)} /> {s.name}
                </button>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  close();
                  const ids = new Map(target.items.map((i) => [i.id, newId()]));
                  void save(newBoard(spaceOf(target), `${target.name} copy`.slice(0, 120), { items: target.items.map((i) => ({ ...i, id: ids.get(i.id)! })), lines: target.lines.map((l) => ({ ...l, id: newId(), a: ids.get(l.a)!, b: ids.get(l.b)! })) }));
                }}
              >
                <Copy className="h-4 w-4" /> Duplicate
              </Button>
              <Button variant="secondary" size="lg" className="!text-danger" onClick={() => void bin(target)}>
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            </div>
          </>
        )}
      </Sheet>
      <Sheet open={sheet?.t === "keep"} onClose={close} title="Where boards are saved">
        <h2 className="pe-10 text-lg font-semibold text-ink">Your boards belong to you</h2>
        <p className="mt-2 text-[15px] leading-6 text-ink-2">Boards, photos and files are saved on this device. We don&apos;t keep a copy, so clearing this browser&apos;s data removes them unless you save them somewhere else too.</p>
        {drive.available && (
          <div className="mt-4 rounded-[18px] border border-line bg-surface p-4">
            <p className="text-[15px] font-medium text-ink">Google Drive</p>
            <p className="mt-1 text-sm leading-5 text-ink-2">
              {drive.state === "on" || drive.state === "syncing"
                ? "Connected. Your boards are in a folder called Snapdeft Boards, and on every device where you connect."
                : drive.message || "Saves your boards in your own Drive and brings them to your other devices. Snapdeft can only see the files it makes, nothing else in your Drive."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {drive.state === "on" || drive.state === "syncing" || drive.state === "error" ? (
                <>
                  <Button size="md" onClick={drive.syncNow} disabled={drive.state === "syncing"}>
                    <RotateCw className={cn("h-4 w-4", drive.state === "syncing" && "animate-spin")} /> Sync now
                  </Button>
                  <Button variant="secondary" onClick={drive.disconnect}>
                    Disconnect
                  </Button>
                </>
              ) : (
                <Button onClick={() => void drive.connect()} disabled={drive.state === "connecting"}>
                  <Cloud className="h-4 w-4" /> {drive.state === "paused" ? "Connect again" : "Connect Google Drive"}
                </Button>
              )}
            </div>
          </div>
        )}
        <div className="mt-3 rounded-[18px] border border-line bg-surface p-4">
          <p className="text-[15px] font-medium text-ink">Backup file</p>
          <p className="mt-1 text-sm leading-5 text-ink-2">Everything in one file. Keep it in iCloud, Dropbox or on a USB stick.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" data-testid="boards-backup" onClick={() => void exportBoards(db).then((b) => saveBlob(b, `snapdeft-boards-${new Date().toISOString().slice(0, 10)}.zip`), () => toast.error("Couldn't make the backup."))}>
              <Download className="h-4 w-4" /> Download
            </Button>
            <Button variant="secondary" onClick={() => restore.current?.click()}>
              <Upload className="h-4 w-4" /> Bring back
            </Button>
            <input
              ref={restore}
              type="file"
              accept=".zip,application/zip"
              hidden
              data-testid="boards-restore"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void importBoards(db, f).then((n) => (close(), toast(`${n} board${n === 1 ? "" : "s"} brought back`)), (err: Error) => toast.error(err.message));
              }}
            />
          </div>
        </div>
      </Sheet>
    </div>
  );
}

function DriveChip({ d, onOpen }: { d: ReturnType<typeof useDrive>; onOpen: () => void }) {
  const text = { off: "Saved on this device", paused: "Tap to sync", connecting: "Connecting", syncing: "Saving to Drive", on: "Saved in Drive", error: "Drive problem" }[d.state];
  const Icon = d.state === "off" || d.state === "error" ? CloudOff : d.state === "syncing" || d.state === "connecting" ? RotateCw : Cloud;
  return (
    <button type="button" onClick={d.state === "paused" ? () => void d.connect() : onOpen} className="glass flex h-12 items-center gap-2 rounded-[18px] px-4 text-sm text-ink-2 hover:text-ink">
      <Icon className={cn("h-4 w-4", Icon === RotateCw && "animate-spin", d.state === "on" && "text-accent")} strokeWidth={1.75} /> {text}
    </button>
  );
}

function Templates({ onPick }: { onPick: (t: TemplateId) => void }) {
  const [all] = useState(() => TEMPLATES.map((t) => ({ ...t, b: newBoard("home", t.name, template(t.id)) })));
  return (
    <ul className="mt-4 grid grid-cols-2 gap-3">
      {all.map((t) => (
        <li key={t.id}>
          <button type="button" data-testid={`template-${t.id}`} onClick={() => onPick(t.id)} className="block w-full overflow-hidden rounded-[22px] border border-line bg-surface text-start transition-[transform,border-color] hover:border-line-strong active:scale-[0.98]">
            {t.id === "blank" ? (
              <span className="bd-canvas !touch-auto grid h-28 place-items-center text-accent" style={{ backgroundSize: "14px 14px" }}>
                <Plus className="h-7 w-7" strokeWidth={1.75} />
              </span>
            ) : (
              <Mini b={t.b} />
            )}
            <span className="block p-3.5">
              <span className="block text-[15px] font-medium text-ink">{t.name}</span>
              <span className="mt-0.5 block text-xs leading-4 text-ink-2">{t.hint}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A small drawing of the board. */
export function Mini({ b, className }: { b: Pick<Board, "items">; className?: string }) {
  const box = bounds(b.items);
  return (
    <span className={cn("bd-canvas !touch-auto block h-28 overflow-hidden", className)} style={{ backgroundSize: "14px 14px" }} aria-hidden>
      {box && (
        <svg viewBox={`${box.x - 24} ${box.y - 24} ${box.w + 48} ${box.h + 48}`} className="h-full w-full p-2" preserveAspectRatio="xMidYMid meet">
          {[...b.items]
            .sort((x, y) => Number(y.kind === "group") - Number(x.kind === "group"))
            .slice(0, 200)
            .map((i) => (
              <rect key={i.id} x={i.x} y={i.y} width={i.w} height={i.h} rx={i.kind === "group" ? 26 : 18} className={cn(`bd-${i.color ?? "plain"}`)} style={{ fill: i.kind === "image" ? "color-mix(in oklab, var(--accent) 45%, var(--surface))" : i.kind === "text" ? "var(--ink-3)" : i.kind === "group" ? "color-mix(in oklab, var(--bdc, var(--surface)) 55%, var(--paper))" : "var(--bdc, var(--surface))", stroke: "var(--line-strong)", strokeWidth: 3 }} />
            ))}
        </svg>
      )}
    </span>
  );
}

function SpaceForm({ edit, canDelete, onSave, onDelete }: { edit: Space | null; canDelete: boolean; onSave: (name: string, color: Color) => void; onDelete: () => void }) {
  const [name, setName] = useState(edit?.name ?? "");
  const [color, setColor] = useState<Color>(edit?.color ?? "blue");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(name.trim(), color);
      }}
    >
      <h2 className="text-lg font-semibold text-ink">{edit ? "Edit space" : "New space"}</h2>
      <p className="mt-1 text-sm leading-5 text-ink-2">Make one for each company, client or part of your life.</p>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} dir="auto" aria-label="Space name" placeholder="Client or company name" className="mt-4 h-12 w-full rounded-[14px] border border-line bg-surface px-4 text-base text-ink outline-none focus:border-accent" />
      <div className="mt-3 flex gap-1" role="group" aria-label="Colour">
        {COLORS.map((c) => (
          <button key={c} type="button" aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)} className="grid h-11 w-11 place-items-center">
            <span className={cn("bd-dot h-7 w-7 rounded-full", `bd-${c}`, c === "plain" && "!bg-ink-3", color === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} />
          </button>
        ))}
      </div>
      <Button type="submit" size="lg" className="mt-4 w-full" disabled={!name.trim()} data-testid="save-space">
        {edit ? "Save" : "Create space"}
      </Button>
      {edit && canDelete && (
        <Button variant="ghost" className="mt-2 w-full !text-danger" onClick={onDelete}>
          Delete space
        </Button>
      )}
    </form>
  );
}

function when(t: number): string {
  const d = Date.now() - t;
  if (d < 60_000) return "just now";
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} min ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
