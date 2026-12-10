"use client";
import { Download, FilePenLine, Signature, Sparkles, WandSparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AiBadge } from "@/components/site/ai-badge";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { Dropzone } from "@/components/ui/dropzone";
import { Busy, FileSummary, toastAiError } from "./common";
import { humanizeFieldName, profileForApi, quickFill, refineFieldType, sanitizeSuggestions, type FormFieldInfo } from "./logic";
import { MyDetailsEditor, useMyDetails } from "./my-details";
import { baseName, friendlyError, isPdf, loadPdfLib, toPdfBlob } from "./pdf";

type Value = string | boolean;
type PdfKind = "text" | "checkbox" | "dropdown" | "optionlist" | "radio";
interface Field extends FormFieldInfo {
  kind: PdfKind;
}

const MAX_AI_FIELDS = 200;

async function readFields(bytes: ArrayBuffer): Promise<{ fields: Field[]; values: Record<string, Value> }> {
  const lib = await loadPdfLib();
  const { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFName, PDFString, PDFHexString } = lib;
  const pdf = await PDFDocument.load(bytes);
  const fields: Field[] = [];
  const values: Record<string, Value> = {};
  for (const f of pdf.getForm().getFields()) {
    const name = f.getName();
    const tu = f.acroField.dict.lookup(PDFName.of("TU"));
    const tooltip = tu instanceof PDFString || tu instanceof PDFHexString ? tu.decodeText().trim() : "";
    const label = (tooltip || humanizeFieldName(name)).slice(0, 300);
    const readOnly = f.isReadOnly();
    if (f instanceof PDFTextField) {
      const ml = f.getMaxLength();
      fields.push({ name, label, type: refineFieldType("text", name, tooltip), kind: "text", multiline: f.isMultiline(), maxLength: ml, readOnly });
      values[name] = f.getText() ?? "";
    } else if (f instanceof PDFCheckBox) {
      fields.push({ name, label, type: "checkbox", kind: "checkbox", readOnly });
      values[name] = f.isChecked();
    } else if (f instanceof PDFDropdown || f instanceof PDFOptionList) {
      fields.push({ name, label, type: "dropdown", kind: f instanceof PDFDropdown ? "dropdown" : "optionlist", options: f.getOptions(), readOnly });
      values[name] = f.getSelected()[0] ?? "";
    } else if (f instanceof PDFRadioGroup) {
      fields.push({ name, label, type: "radio", kind: "radio", options: f.getOptions(), readOnly });
      values[name] = f.getSelected() ?? "";
    }
  }
  return { fields, values };
}

async function fillPdf(bytes: ArrayBuffer, fields: Field[], values: Record<string, Value>, flatten: boolean, safeMode: boolean): Promise<{ blob: Blob; skipped: string[] }> {
  const { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFName, PDFBool } = await loadPdfLib();
  const pdf = await PDFDocument.load(bytes);
  const form = pdf.getForm();
  const skipped: string[] = [];
  for (const info of fields) {
    if (info.readOnly || !(info.name in values)) continue;
    const v = values[info.name];
    try {
      const f = form.getField(info.name);
      const text = typeof v === "string" && v ? v : null;
      if (f instanceof PDFTextField) f.setText(text ? (info.maxLength ? text.slice(0, info.maxLength) : text) : undefined);
      else if (f instanceof PDFCheckBox) {
        if (v === true) f.check();
        else f.uncheck();
      } else if (f instanceof PDFDropdown || f instanceof PDFOptionList || f instanceof PDFRadioGroup) {
        if (text) f.select(text);
        else f.clear();
      }
    } catch {
      skipped.push(info.label);
    }
  }
  if (safeMode) {
    // Ask viewers to draw the fields themselves (needed for characters the built-in font can't encode).
    form.acroForm.dict.set(PDFName.of("NeedAppearances"), PDFBool.True);
    return { blob: toPdfBlob(await pdf.save({ updateFieldAppearances: false })), skipped };
  }
  if (flatten) form.flatten();
  return { blob: toPdfBlob(await pdf.save()), skipped };
}

export function FillForm({ onUseSign }: { onUseSign?: () => void }) {
  const { config } = useConfig();
  const { getToken } = useAuth();
  const { profile, save, clear } = useMyDetails();
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [filledBy, setFilledBy] = useState<Record<string, "ai" | "quick">>({});
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const pick = async (files: File[]) => {
    const f = files[0];
    if (!f || !isPdf(f)) return void toast.error("Please choose a PDF file.");
    setBusy("Looking for form fields…");
    try {
      const buf = await f.arrayBuffer();
      const r = await readFields(buf.slice(0));
      setFile(f);
      setBytes(buf);
      setFields(r.fields);
      setValues(r.values);
      setFilledBy({});
    } catch (e) {
      toast.error(friendlyError(e, "Couldn't read this PDF's form."));
    } finally {
      setBusy(null);
    }
  };

  const apply = (suggested: Record<string, Value>, by: "ai" | "quick") => {
    const n = Object.keys(suggested).length;
    setValues((cur) => ({ ...cur, ...suggested }));
    setFilledBy((cur) => ({ ...cur, ...Object.fromEntries(Object.keys(suggested).map((k) => [k, by])) }));
    if (n) {
      haptic("success");
      toast.success(`Filled ${n} field${n === 1 ? "" : "s"} 🎉`, { description: "Check them before you download." });
    } else toast.message("Nothing matched your details", { description: "Add more in My details, or fill the fields by hand." });
  };

  const apiProfile = profileForApi(profile);
  const hasProfile = Object.keys(apiProfile).length > 0;

  const quick = () => {
    if (!hasProfile) return void toast.message("Add your details first", { description: "Open My details above and fill in what you like." });
    apply(quickFill(fields, apiProfile), "quick");
  };

  const aiFill = async () => {
    if (!hasProfile) return void toast.message("Add your details first", { description: "Open My details above — the AI only uses what you save there." });
    const editable = fields.filter((f) => !f.readOnly);
    const payload = editable.slice(0, MAX_AI_FIELDS).map((f) => ({
      name: f.name.slice(0, 200),
      label: f.label.slice(0, 300),
      type: f.type,
      ...(f.options?.length ? { options: f.options.slice(0, 100).map((o) => o.slice(0, 200)) } : {}),
    }));
    setBusy("Filling with AI…");
    try {
      const res = await api<{ values: Record<string, unknown> }>("/api/v1/ai/form-fill", { body: { fields: payload, profile: apiProfile }, token: getToken });
      apply(sanitizeSuggestions(editable, res.values ?? {}), "ai");
      if (editable.length > MAX_AI_FIELDS) toast.message(`AI looked at the first ${MAX_AI_FIELDS} fields`);
    } catch (e) {
      haptic("error");
      toastAiError(e instanceof ApiClientError ? e : new Error(friendlyError(e, "Auto-fill failed. Try again.")), "Auto-fill failed. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const download = async () => {
    if (!file || !bytes) return;
    setBusy("Preparing your PDF…");
    try {
      let out: { blob: Blob; skipped: string[] };
      try {
        out = await fillPdf(bytes.slice(0), fields, values, flatten, false);
      } catch (e) {
        if (!/encode|font/i.test((e as Error).message ?? "")) throw e;
        out = await fillPdf(bytes.slice(0), fields, values, false, true);
        toast.message("Saved without locking", { description: "Some characters (like Arabic) need your PDF viewer to draw them, so the form stays editable." });
      }
      if (out.skipped.length) toast.warning(`${out.skipped.length} field${out.skipped.length === 1 ? "" : "s"} couldn't be set`, { description: out.skipped.slice(0, 5).join(", ") });
      await deliverResult(out.blob, `${baseName(file.name)} (filled).pdf`, "scanner", { kind: "form-fill" });
    } catch (e) {
      haptic("error");
      toast.error(friendlyError(e, "Couldn't save the filled PDF."));
    } finally {
      setBusy(null);
    }
  };

  const editor = <MyDetailsEditor profile={profile} onChange={save} onClear={clear} />;

  if (!file) {
    return (
      <div className="space-y-4">
        {busy ? (
          <Busy label={busy} />
        ) : (
          <Dropzone
            accept="application/pdf,.pdf"
            onFiles={pick}
            testId="form-dropzone"
            icon={<FilePenLine className="h-6 w-6" />}
            title="Add a PDF form"
            subtitle="Fill its fields here, or auto-fill them from My details. Nothing is uploaded unless you use AI."
          />
        )}
        {editor}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FileSummary
        file={file}
        detail={`${fields.length} field${fields.length === 1 ? "" : "s"}`}
        onClear={() => {
          setFile(null);
          setBytes(null);
          setFields([]);
        }}
      />
      {editor}

      {!fields.length ? (
        <div className="card space-y-3 p-6 text-center" data-testid="form-no-fields">
          <FilePenLine className="mx-auto h-6 w-6 text-ink-3" />
          <p className="font-semibold text-ink">📄 This PDF has no fillable fields</p>
          <p className="text-sm text-ink-2">It may be a flat or scanned form. You can still add your signature and the date.</p>
          {onUseSign && (
            <Button variant="secondary" className="mx-auto" onClick={onUseSign}>
              <Signature className="h-4 w-4" /> Go to Sign
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <Button variant="secondary" onClick={quick} disabled={!!busy} data-testid="form-quickfill">
              <WandSparkles className="h-4 w-4" /> Quick fill from My details
            </Button>
            <p className="text-xs font-medium text-success">Free · runs on your device</p>
            <SignInGate enabled={config.features.aiFormFill} what="AI auto-fill">
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={aiFill} disabled={!!busy} data-testid="form-ai-fill">
                  <Sparkles className="h-4 w-4" /> Auto-fill with AI
                </Button>
                <AiBadge credits={1} />
                <span className="text-sm text-ink-2">Understands labels in any language. Sends field names and My details only.</span>
              </div>
            </SignInGate>
          </div>

          <div className="card grid gap-4 p-5 sm:grid-cols-2" data-testid="form-fields">
            {fields.map((f) => (
              <FieldControl
                key={f.name}
                field={f}
                value={values[f.name]}
                by={filledBy[f.name]}
                onChange={(v) => {
                  setValues((cur) => ({ ...cur, [f.name]: v }));
                  setFilledBy((cur) => {
                    if (!(f.name in cur)) return cur;
                    const next = { ...cur };
                    delete next[f.name];
                    return next;
                  });
                }}
              />
            ))}
          </div>

          <div className="card space-y-4 p-5">
            <div data-testid="form-flatten">
              <Switch checked={flatten} onChange={setFlatten} label="Lock the answers (flatten)" description="Makes the filled form non-editable — best for sending." />
            </div>
            {busy ? (
              <Busy label={busy} />
            ) : (
              <Button size="lg" onClick={download} data-testid="form-download">
                <Download className="h-5 w-5" /> Download filled PDF
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function FieldControl({ field: f, value, by, onChange }: { field: Field; value: Value | undefined; by?: "ai" | "quick"; onChange: (v: Value) => void }) {
  const id = `ff-${f.name.replace(/[^A-Za-z0-9_-]/g, "_")}`;
  const badge = by ? (
    <span className={cn("ms-2 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase", by === "ai" ? "bg-grad text-white" : "bg-accent/12 text-accent")}>{by === "ai" ? "AI" : "Filled"}</span>
  ) : null;
  const ring = by ? "border-accent/60" : "";

  if (f.type === "checkbox") {
    return (
      <div className={cn("rounded-2xl border border-line p-3", f.multiline && "sm:col-span-2")} data-testid="form-field" data-field-name={f.name}>
        <Switch checked={value === true} onChange={onChange} label={f.label} disabled={f.readOnly} />
        {badge}
      </div>
    );
  }
  return (
    <div className={cn("space-y-1.5", f.multiline && "sm:col-span-2")} data-testid="form-field" data-field-name={f.name}>
      <label htmlFor={id} className="flex items-center text-sm font-medium text-ink">
        <span className="truncate" title={f.name}>
          {f.label}
        </span>
        {badge}
      </label>
      {f.type === "dropdown" || f.type === "radio" ? (
        <Select id={id} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} disabled={f.readOnly} className={ring}>
          <option value="">—</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      ) : f.multiline ? (
        <Textarea id={id} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} readOnly={f.readOnly} maxLength={f.maxLength} dir="auto" className={ring} />
      ) : (
        <Input
          id={id}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          readOnly={f.readOnly}
          maxLength={f.maxLength}
          placeholder={f.type === "date" ? "e.g. 31/12/2026" : undefined}
          dir="auto"
          className={ring}
        />
      )}
    </div>
  );
}
