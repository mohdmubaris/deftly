import { describe, expect, it } from "vitest";
import {
  buildChatPayload,
  clampRect,
  fracRectToPdf,
  humanizeFieldName,
  joinPages,
  layoutImagePage,
  moveItem,
  PAGE_SIZES,
  parseAnswer,
  parseStoredProfile,
  profileForApi,
  quickFill,
  refineFieldType,
  rotateBy,
  rotatedSize,
  sanitizeSuggestions,
  type FormFieldInfo,
} from "./logic";

const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(0.01);

describe("layoutImagePage", () => {
  it("centres a portrait photo on portrait A4 inside the margins", () => {
    const l = layoutImagePage(1000, 2000, "a4", 36);
    expect([l.pageW, l.pageH]).toEqual(PAGE_SIZES.a4);
    expect(l.h).toBeCloseTo(841.89 - 72, 2);
    close(l.w, l.h / 2);
    close(l.x, (l.pageW - l.w) / 2);
    close(l.y, 36);
  });

  it("turns the page landscape for landscape images", () => {
    const l = layoutImagePage(3000, 2000, "letter", 0);
    expect(l.pageW).toBe(792);
    expect(l.pageH).toBe(612);
    close(l.w, 792);
    close(l.h, 528);
    close(l.y, (612 - 528) / 2);
  });

  it("fit pages take the image's shape plus margins", () => {
    const l = layoutImagePage(400, 200, "fit", 18);
    close(l.w, 841.89);
    close(l.h, 420.945);
    close(l.pageW, 841.89 + 36);
    close(l.pageH, 420.945 + 36);
    expect(l.x).toBe(18);
  });
});

describe("small helpers", () => {
  it("moves items", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, -5)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a"], 3, 0)).toEqual(["a"]);
  });
  it("rotates", () => {
    expect(rotateBy(0, -90)).toBe(270);
    expect(rotateBy(270, 90)).toBe(0);
    expect(rotatedSize(10, 20, 90)).toEqual({ w: 20, h: 10 });
    expect(rotatedSize(10, 20, 180)).toEqual({ w: 10, h: 20 });
  });
  it("clamps rects onto the page", () => {
    expect(clampRect({ x: 0.9, y: -0.2, w: 0.3, h: 0.1 })).toEqual({ x: 0.7, y: 0, w: 0.3, h: 0.1 });
  });
  it("joins pages", () => {
    expect(joinPages(["  one "])).toBe("one");
    expect(joinPages(["a", "b"])).toBe("— Page 1 —\na\n\n— Page 2 —\nb");
  });
});

describe("fracRectToPdf", () => {
  const box = { x0: 0, y0: 0, width: 600, height: 800, rotation: 0 };
  it("flips y for unrotated pages", () => {
    expect(fracRectToPdf({ x: 0.1, y: 0.1, w: 0.5, h: 0.25 }, box)).toEqual({ x: 60, y: 800 - 80 - 200, width: 300, height: 200, rotate: 0 });
  });
  it("respects the crop box origin", () => {
    const p = fracRectToPdf({ x: 0, y: 0, w: 1, h: 1 }, { ...box, x0: 10, y0: 20 });
    expect(p).toEqual({ x: 10, y: 20, width: 600, height: 800, rotate: 0 });
  });
  it("handles 90° pages (displayed 800 × 600)", () => {
    // Bottom-left of a full-page rect on screen is (0, 600) → PDF (600, 0)
    expect(fracRectToPdf({ x: 0, y: 0, w: 1, h: 1 }, { ...box, rotation: 90 })).toEqual({ x: 600, y: 0, width: 800, height: 600, rotate: 90 });
  });
  it("handles 180° pages", () => {
    expect(fracRectToPdf({ x: 0, y: 0, w: 1, h: 1 }, { ...box, rotation: 180 })).toEqual({ x: 600, y: 800, width: 600, height: 800, rotate: 180 });
  });
  it("handles 270° pages", () => {
    expect(fracRectToPdf({ x: 0, y: 0, w: 1, h: 1 }, { ...box, rotation: 270 })).toEqual({ x: 0, y: 800, width: 800, height: 600, rotate: 270 });
    expect(fracRectToPdf({ x: 0, y: 0, w: 1, h: 1 }, { ...box, rotation: -90 }).rotate).toBe(270);
  });
});

describe("chat", () => {
  it("builds alternating payloads that start and end with the user", () => {
    const p = buildChatPayload([
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello [Page 1]" },
      { role: "user", content: "  " },
      { role: "user", content: "When does it end?" },
    ]);
    expect(p.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(p[2].content).toBe("When does it end?");
  });
  it("drops a question whose answer was stopped empty", () => {
    const p = buildChatPayload([
      { role: "user", content: "One" },
      { role: "assistant", content: "" },
      { role: "user", content: "Two" },
    ]);
    expect(p).toEqual([{ role: "user", content: "Two" }]);
  });
  it("keeps at most 20 messages and truncates long ones", () => {
    const h = Array.from({ length: 31 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: "x".repeat(5000) }));
    const p = buildChatPayload(h);
    expect(p.length).toBeLessThanOrEqual(20);
    expect(p[0].role).toBe("user");
    expect(p[p.length - 1].role).toBe("user");
    expect(p[0].content.length).toBe(4000);
  });
  it("parses citations and bold", () => {
    expect(parseAnswer("Ends **31 May** [Page 3] and [p. 4-5].")).toEqual([
      { t: "text", v: "Ends " },
      { t: "bold", v: "31 May" },
      { t: "text", v: " " },
      { t: "page", v: 3 },
      { t: "text", v: " and " },
      { t: "page", v: 4 },
      { t: "page", v: 5 },
      { t: "text", v: "." },
    ]);
  });
});

describe("forms", () => {
  it("humanizes field names", () => {
    expect(humanizeFieldName("topmostSubform[0].Page1[0].full_nameOfApplicant[0]")).toBe("Full name of applicant");
    expect(humanizeFieldName("Text1")).toBe("Text 1");
  });
  it("detects date fields", () => {
    expect(refineFieldType("text", "DOB", "")).toBe("date");
    expect(refineFieldType("text", "x", "Date of birth")).toBe("date");
    expect(refineFieldType("text", "Name", "")).toBe("text");
    expect(refineFieldType("checkbox", "Date", "")).toBe("checkbox");
  });

  const fields: FormFieldInfo[] = [
    { name: "form.FirstName[0]", label: "", type: "text" },
    { name: "Text2", label: "Surname", type: "text" },
    { name: "email_address", label: "", type: "text" },
    { name: "CompanyName", label: "", type: "text" },
    { name: "Applicant Name", label: "", type: "text" },
    { name: "emergency_contact_name", label: "", type: "text" },
    { name: "dob", label: "", type: "date" },
    { name: "Agree", label: "Email me", type: "checkbox" },
    { name: "Locked email", label: "", type: "text", readOnly: true },
  ];
  it("quick-fills from My details without touching other people's fields", () => {
    const v = quickFill(fields, { firstName: "Sara", lastName: "Ali", email: "s@x.ae", company: "Acme", fullName: "Sara Ali", dateOfBirth: "1990-01-02" });
    expect(v).toEqual({
      "form.FirstName[0]": "Sara",
      Text2: "Ali",
      email_address: "s@x.ae",
      CompanyName: "Acme",
      "Applicant Name": "Sara Ali",
      dob: "1990-01-02",
    });
  });
  it("sanitizes AI suggestions", () => {
    const f: FormFieldInfo[] = [
      { name: "a", label: "", type: "checkbox" },
      { name: "b", label: "", type: "dropdown", options: ["Male", "Female"] },
      { name: "c", label: "", type: "text", maxLength: 3 },
      { name: "d", label: "", type: "radio", options: ["Yes"] },
    ];
    expect(sanitizeSuggestions(f, { a: "yes", b: "female", c: "abcdef", d: "Maybe", zz: "x" })).toEqual({ a: true, b: "Female", c: "abc" });
  });
  it("stores and flattens the profile", () => {
    const p = parseStoredProfile(JSON.stringify({ values: { fullName: " Sara ", email: "", bad: 3 }, extras: [{ label: "Visa no", value: "V1" }, { nope: 1 }] }));
    expect(p.extras).toHaveLength(1);
    expect(profileForApi(p)).toEqual({ fullName: "Sara", "Visa no": "V1" });
    expect(parseStoredProfile("{oops")).toEqual({ values: {}, extras: [] });
  });
});
