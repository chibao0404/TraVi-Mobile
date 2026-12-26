// Deterministic diagnostic scorer. Values describe transcript evidence, never mutate product context.
export const scorerVersion = "sl00-whisper-scorer/2";
const left = "(?<![\\p{L}\\p{N}])";
const right = "(?![\\p{L}\\p{N}])";
const edge = "[\\p{L}\\p{N}]";
const single = ["", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
const words = new Map(single.slice(1).map((word, i) => [word, i + 1]));
for (const [prefix, base] of [["mười", 10], ["hai mươi", 20], ["ba mươi", 30]]) {
  words.set(prefix, base);
  for (let i = 1; i <= 9; i++) {
    words.set(prefix + " " + (i === 5 ? "lăm" : i === 1 && base > 10 ? "mốt" : single[i]), base + i);
  }
}
words.set("bẩy", 7); words.set("tư", 4);
const quantity = "(?:" + [...words.keys()].sort((a, b) => b.length - a.length).join("|") + "|\\d{1,2})";
const valueOf = s => words.get(s) ?? Number(s);
const places = ["đà lạt", "đà nẵng", "huế", "hội an", "cần thơ"];
const fold = s => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gu, "d");
const clean = s => s.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
const found = (s, phrase) => new RegExp(left + RegExp.escape(phrase) + right, "u").test(s);
const hit = value => ({ state: "FOUND", value });
const ambiguous = () => ({ state: "AMBIGUOUS" });
const missing = () => ({ state: "MISSING" });
const unsupported = () => ({ state: "UNSUPPORTED_FORM" });
const unique = values => [...new Map(values.map(value => [JSON.stringify(value), value])).values()];
function classify(values) {
  const candidates = unique(values);
  return candidates.length > 1 ? ambiguous() : candidates.length === 1 ? hit(candidates[0]) : missing();
}

function location(text) {
  const spaced = text.replace(/[-‐‑–—]/gu, " ").replace(/\s+/gu, " ");
  const exact = places.filter(place => found(spaced, place));
  if (exact.length) return classify(exact);
  return places.some(place => found(fold(spaced), fold(place))) ? ambiguous() : missing();
}
const phasePattern = new RegExp(left + "(nhận|trả)(?:\\s+phòng)?(?=\\s+(?:ngày|lúc|từ|\\d))", "gu");
const yearWords = "hai (?:nghìn|ngàn)(?: không trăm)? hai mươi bảy";
const calendarPattern = new RegExp("(?<![" + edge.slice(1, -1) + "/.\\-])" +
  "(?:(?<d1>\\d{1,2})\\s*[/.-]\\s*(?<m1>\\d{1,2})(?:\\s*[/.-]\\s*(?<y1>\\d{4}))?(?!\\s*[/.-]\\s*\\d)|" +
  "(?<d2>" + quantity + ")\\s+tháng\\s+(?<m2>" + quantity +
  ")(?:\\s+năm\\s+(?<y2>\\d{4}|" + yearWords + "))?)" + right, "gu");
function dates(text) {
  const groups = { checkIn: [], checkOut: [], unscoped: [] };
  for (const match of text.matchAll(calendarPattern)) {
    const { d1, m1, y1, d2, m2, y2 } = match.groups;
    const pre = text.slice(0, match.index);
    const lastPhase = [...pre.matchAll(phasePattern)].at(-1)?.[1];
    const hasDayMarker = /(?:^|[\s,;])ngày\s*$/u.test(pre);
    if (!lastPhase && !hasDayMarker) continue;
    const following = text.slice(match.index + match[0].length);
    const uncertainYear = !y1 && !y2 && /^\s+năm\s+(?:\d|một|hai)/u.test(following);
    const year = y1 ? Number(y1) : y2 ? (/^\d/u.test(y2) ? Number(y2) : 2027) : null;
    const field = lastPhase === "nhận" ? "checkIn" : lastPhase === "trả" ? "checkOut" : "unscoped";
    groups[field].push({ day: valueOf(d1 ?? d2), month: valueOf(m1 ?? m2), year, uncertainYear });
  }
  return Object.fromEntries(Object.entries(groups).map(([key, values]) => {
    if (values.some(value => value.uncertainYear)) return [key, unsupported()];
    if (key === "unscoped" && values.length) return [key, { state: "AMBIGUOUS", candidates: unique(values.map(({ day, month, year }) => ({ day, month, year }))) }];
    const result = classify(values.map(({ day, month, year }) => ({ day, month, year })));
    if (result.state !== "FOUND") return [key, result];
    const { day, month, year } = result.value;
    const leap = year === null || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
    const dayLimit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
    return [key, { ...result, calendar: day > 0 && day <= dayLimit ? (year === null ? "YEAR_UNSPECIFIED" : "VALID_DATE") : "INVALID_DATE" }];
  }));
}

function guests(text) {
  const term = new RegExp(left + "(" + quantity + ")\\s*(?:vị\\s+)?(?:khách|người)" + right, "gu");
  const group = new RegExp(left + "nhóm\\s+(" + quantity + ")" + right + "(?!\\s+(?:phòng|ngày|đêm|giường)" + right + ")", "gu");
  const correction = new RegExp(left + "không phải\\s+" + quantity + "(?:\\s+(?:khách|người))?\\s+mà(?:\\s+là)?\\s+(" +
    quantity + ")\\s*(?:khách|người)" + right, "u");
  const corrected = text.match(correction);
  const source = corrected ? text.slice(corrected.index + corrected[0].length) : text;
  const numbered = [...source.matchAll(term)].map(m => valueOf(m[1]));
  const guestContext = /(?:tìm|cần|muốn|đặt|ở|phòng|khách)/u.test(source);
  const grouped = guestContext ? [...source.matchAll(group)].map(m => valueOf(m[1])) : [];
  if (!corrected && /không phải/u.test(text) && (numbered.length || grouped.length)) return ambiguous();
  return classify([...(corrected ? [valueOf(corrected[1])] : []), ...numbered, ...grouped]);
}

const amenities = { desk: "bàn làm việc", window: "cửa sổ lớn", doubleBed: "giường đôi" };
function requirement(text, phrase) {
  const mentions = [...text.matchAll(new RegExp(left + RegExp.escape(phrase) + right, "gu"))];
  const values = mentions.map(m => {
    const before = text.slice(0, m.index).split(/[.,!?;]|\bnhưng\b|\bcòn\b/u).at(-1).trim();
    const after = text.slice(m.index + phrase.length);
    if (/(?:không (?:được|muốn) có|tránh(?: phòng)? có|loại trừ)$/u.test(before)) return "EXCLUDED";
    if (/(?:không|chẳng) (?:cần|bắt buộc)(?: phòng)?(?: có)?$/u.test(before)) return "NOT_REQUIRED";
    if (/(?:ưu tiên|thích)(?: phòng)?(?: có)?$/u.test(before) || /^\s*(?:thì tốt|là tốt)/u.test(after)) return "PREFERRED";
    if (/(?:bắt buộc|phải|cần)(?: phòng)?(?: có)?$/u.test(before) && !/(?:không|chẳng)\s/u.test(before)) return "REQUIRED";
    return "UNKNOWN_LEVEL";
  });
  const result = classify(values);
  if (result.state === "FOUND" && result.value === "UNKNOWN_LEVEL") return unsupported();
  return result;
}
export function parseTranscriptEvidence(text) {
  const normalized = clean(text);
  return { place: location(normalized), guests: guests(normalized), ...dates(normalized),
    ...Object.fromEntries(Object.entries(amenities).map(([key, phrase]) => [key, requirement(normalized, phrase)])) };
}
export function scoreTranscriptOffline(text, expected) {
  const fields = parseTranscriptEvidence(text);
  return Object.fromEntries(Object.entries(expected).map(([key, value]) => {
    const field = fields[key];
    if (!field || field.state !== "FOUND") return [key, field?.state ?? "UNSUPPORTED_FORM"];
    const same = typeof value === "object" && value !== null ?
      Object.keys(value).length === Object.keys(field.value).length &&
        Object.entries(value).every(([part, item]) => field.value[part] === item) : value === field.value;
    if (field.calendar === "INVALID_DATE") return [key, "INVALID_DATE"];
    return [key, same ? "MATCH" : "MISMATCH"];
  }));
}
