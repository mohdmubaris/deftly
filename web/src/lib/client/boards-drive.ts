"use client";
/**
 * Keeps boards in the person's own Google Drive, in a folder called "Snapdeft Boards".
 * Uses the `drive.file` permission: Snapdeft can only see files it created itself, nothing else in the Drive.
 * The access key stays in memory and goes straight from this browser to Google; our servers never see it.
 */
import { boardSchema, boardVersion, filesOf, mergeBoards, mergeSpaces, spaceSchema, version, type Board, type Space } from "@/lib/boards/model";
import type { BoardFile } from "./boards-db";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

interface DriveFile {
  id: string;
  name: string;
  appProperties?: Record<string, string>;
}
/** The parts of BoardsDb a sync needs. */
export interface SyncStore {
  boards(): Promise<Board[]>;
  putBoard(b: Board): Promise<Board>;
  spaces(): Promise<Space[]>;
  putSpaces(s: Space[]): Promise<void>;
  file(id: string): Promise<BoardFile | undefined>;
  fileIds(): Promise<Set<string>>;
  putFile(f: BoardFile): Promise<void>;
}

export class DriveError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export class DriveSync {
  private remote = new Map<string, DriveFile>();
  private folder: string | null = null;
  private running: Promise<void> | null = null;
  constructor(
    private store: SyncStore,
    private token: string,
    private http: typeof fetch = (...a) => fetch(...a),
  ) {}

  private async call(url: string, init: RequestInit = {}): Promise<Response> {
    const r = await this.http(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${this.token}` } });
    if (r.ok) return r;
    const body = await r.text().catch(() => "");
    if (r.status === 401) throw new DriveError(401, "Google Drive needs you to connect again.");
    if (/storageQuota/i.test(body)) throw new DriveError(403, "Your Google Drive is full.");
    if (r.status === 403) throw new DriveError(403, "Google Drive didn't allow this. Connect again and tick the Drive box.");
    throw new DriveError(r.status, "Google Drive isn't answering right now. Your boards are safe on this device.");
  }

  private async list() {
    this.remote.clear();
    let page = "";
    do {
      const q = new URLSearchParams({ q: "trashed=false and appProperties has { key='snapdeft' and value='boards' }", fields: "nextPageToken,files(id,name,appProperties)", pageSize: "1000", orderBy: "createdTime" });
      if (page) q.set("pageToken", page);
      const j = (await (await this.call(`${API}?${q}`)).json()) as { nextPageToken?: string; files: DriveFile[] };
      for (const f of j.files) {
        const key = f.appProperties?.key;
        if (key && !this.remote.has(key)) this.remote.set(key, f);
      }
      page = j.nextPageToken ?? "";
    } while (page);
  }
  private async ensureFolder() {
    this.folder = this.remote.get("folder")?.id ?? null;
    if (this.folder) return;
    const r = await this.call(`${API}?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Snapdeft Boards", mimeType: "application/vnd.google-apps.folder", appProperties: { snapdeft: "boards", key: "folder" } }) });
    this.folder = ((await r.json()) as { id: string }).id;
  }
  private async putJson(key: string, name: string, ver: string, data: unknown) {
    const old = this.remote.get(key);
    const meta = { name, appProperties: { snapdeft: "boards", key, ver }, ...(old ? {} : { parents: [this.folder!] }) };
    const edge = `snapdeft${crypto.randomUUID()}`;
    const body = `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${edge}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n--${edge}--`;
    const r = await this.call(`${UPLOAD}${old ? `/${old.id}` : ""}?uploadType=multipart&fields=id,name,appProperties`, { method: old ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${edge}` }, body });
    this.remote.set(key, (await r.json()) as DriveFile);
  }
  private async getJson(f: DriveFile): Promise<unknown> {
    return (await this.call(`${API}/${encodeURIComponent(f.id)}?alt=media`)).json().catch(() => null);
  }

  /** One full round: get what's new, join it with this device, send what's missing. Calls during a round share it. */
  sync(): Promise<void> {
    this.running ??= this.round().finally(() => (this.running = null));
    return this.running;
  }
  private async round() {
    await this.list();
    await this.ensureFolder();

    // Spaces
    let spaces = await this.store.spaces();
    const rs = this.remote.get("spaces");
    const mine = version(spaces);
    if (rs && rs.appProperties?.ver !== mine) {
      const got = ((await this.getJson(rs)) as unknown[] | null) ?? [];
      spaces = mergeSpaces(spaces, Array.isArray(got) ? got.flatMap((s) => spaceSchema.safeParse(s).data ?? []) : []);
      if (version(spaces) !== mine) await this.store.putSpaces(spaces);
    }
    if (rs?.appProperties?.ver !== version(spaces)) await this.putJson("spaces", "Spaces.json", version(spaces), spaces);

    // Boards
    const all = await this.store.boards();
    // Boards shared by someone else are kept by their owner; only the files this person added to them go in here.
    const local = new Map(all.filter((b) => !b.from).map((b) => [b.id, b]));
    const ids = new Set([...local.keys(), ...[...this.remote.keys()].filter((k) => k.startsWith("board-")).map((k) => k.slice(6))]);
    for (const id of ids) {
      const key = `board-${id}`;
      const r = this.remote.get(key);
      let b = local.get(id);
      if (r && (!b || r.appProperties?.ver !== boardVersion(b))) {
        const got = boardSchema.safeParse(await this.getJson(r)).data;
        if (got && got.id === id) {
          b = await this.store.putBoard(b ? mergeBoards(b, got) : got);
          local.set(id, b);
        } else if (!b) continue;
      }
      if (b && r?.appProperties?.ver !== boardVersion(b)) await this.putJson(key, `${b.name || "Board"}.json`, boardVersion(b), b);
    }

    // Photos and files, kept as normal files the person can open in Drive
    const have = await this.store.fileIds();
    for (const b of [...local.values(), ...all.filter((x) => x.from)]) {
      if (b.deletedAt) continue;
      for (const ref of b.items.flatMap(filesOf)) {
        if (ref.d || this.remote.has(`file-${ref.id}`) || !have.has(ref.id)) continue;
        const f = await this.store.file(ref.id);
        if (f) await this.sendFile(f);
      }
    }
  }
  private async sendFile(f: BoardFile) {
    const key = `file-${f.id}`;
    const start = await this.call(`${UPLOAD}?uploadType=resumable&fields=id,name,appProperties`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Upload-Content-Type": f.type },
      body: JSON.stringify({ name: f.name, parents: [this.folder!], appProperties: { snapdeft: "boards", key } }),
    });
    const to = start.headers.get("location");
    if (!to || !to.startsWith("https://www.googleapis.com/")) throw new DriveError(500, "Google Drive isn't answering right now. Your boards are safe on this device.");
    const r = await this.call(to, { method: "PUT", headers: { "Content-Type": f.type }, body: f.blob });
    this.remote.set(key, (await r.json()) as DriveFile);
  }
  /** Lets people with the link see one file, for a shared board. Returns its Drive id, or null when it isn't this person's file. */
  async publish(fileId: string): Promise<string | null> {
    const r = this.remote.get(`file-${fileId}`);
    if (!r) return null;
    await this.call(`${API}/${encodeURIComponent(r.id)}/permissions?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "reader", type: "anyone" }) });
    return r.id;
  }
  /** Makes a file private again after sharing ends. */
  async unpublish(fileId: string) {
    const r = this.remote.get(`file-${fileId}`);
    if (r) await this.call(`${API}/${encodeURIComponent(r.id)}/permissions/anyoneWithLink`, { method: "DELETE" });
  }
  /** Fetches a photo or file that was added on another device, and keeps it here. */
  async fetchFile(want: { id: string; name: string; type: string; size: number }): Promise<BoardFile | null> {
    const r = this.remote.get(`file-${want.id}`);
    if (!r) return null;
    const blob = await (await this.call(`${API}/${encodeURIComponent(r.id)}?alt=media`)).blob();
    const f: BoardFile = { ...want, blob: blob.slice(0, blob.size, want.type) };
    await this.store.putFile(f);
    return f;
  }
}
