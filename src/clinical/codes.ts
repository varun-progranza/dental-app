/**
 * Billing-code helpers ported verbatim from the web app
 * (frontend/src/utils/dedupeCodes.ts and treatmentStatus.ts); keep in sync.
 */
interface DedupableCode {
  code: string;
  category?: string | null;
  tooth_fdi?: string | null;
  treatment_status?: string | null;
  confidence?: number;
}

/**
 * The AI can describe one procedure twice (e.g. "root canal on 36" and
 * "return to complete root canal on 36"), which yields the same code twice.
 * Keep one row per code + tooth + status, with the highest confidence,
 * in first-seen order.
 */
export function dedupeCodes<T extends DedupableCode>(codes: T[]): T[] {
  const byKey = new Map<string, T>();
  for (const c of codes) {
    const key = `${c.code}|${c.tooth_fdi ?? ""}|${c.treatment_status ?? ""}`;
    const existing = byKey.get(key);
    if (!existing || (c.confidence ?? 0) > (existing.confidence ?? 0)) {
      byKey.set(key, c);
    }
  }
  return [...byKey.values()];
}

/** Code categories that are always billed against a specific tooth. */
const TOOTH_SPECIFIC_CATEGORIES = ["restoration", "endodontic", "prosthodontic", "crown", "surgery", "removal"];

/**
 * A filling, root canal, crown or extraction code with no tooth cannot be billed and is
 * usually the AI misreading a phrase like "before the final restoration".
 * Drop those; keep tooth-less codes such as exams and radiographs.
 */
export function dropToothlessToothCodes<T extends DedupableCode>(codes: T[]): T[] {
  // Same code already on a specific tooth: the tooth-less copy is a duplicate.
  const onATooth = new Set(codes.filter((c) => c.tooth_fdi).map((c) => c.code));
  return codes.filter((c) => {
    if (c.tooth_fdi) return true;
    if (onATooth.has(c.code)) return false;
    const category = (c.category || "").toLowerCase();
    return !TOOTH_SPECIFIC_CATEGORIES.some((t) => category.includes(t));
  });
}

/**
 * Decide whether a suggested billing code is for a procedure PERFORMED at this
 * visit or one that is only PLANNED (DEF-00301). Deterministic: a code counts
 * as performed only when the note's procedures_performed list contains a
 * matching procedure for the same tooth. Anything uncertain is "planned", so
 * a planned restoration is never presented as a completed, billable procedure.
 */

export type TreatmentStatus = "performed" | "planned";

interface ProcedureEntry {
  procedure_name?: string | null;
  tooth_fdi?: string | null;
}

interface StatusSource {
  procedures_performed?: ReadonlyArray<ProcedureEntry> | null;
}

const STOP_WORDS = new Set([
  "tooth", "teeth", "surface", "surfaces", "with", "and", "the", "for", "planned",
  "recommended", "procedure", "treatment", "restoration", "restorative",
]);

function significantWords(text: string | null | undefined): Set<string> {
  return new Set(
    (text || "")
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length > 3 && !STOP_WORDS.has(w)),
  );
}

function normalizeTooth(tooth: string | null | undefined): string | null {
  const digits = (tooth || "").replace(/[^0-9]/g, "");
  return digits || null;
}

export function classifyTreatmentStatus(
  item: { tooth?: string | null; procedure?: string | null },
  clinicalJson: StatusSource | null | undefined,
): TreatmentStatus {
  const performed = clinicalJson?.procedures_performed || [];
  const tooth = normalizeTooth(item.tooth);
  const words = significantWords(item.procedure);
  if (words.size === 0) return "planned";

  const match = performed.some((p) => {
    if (normalizeTooth(p.tooth_fdi) !== tooth) return false;
    const performedWords = significantWords(p.procedure_name);
    return [...words].some((w) => performedWords.has(w));
  });
  return match ? "performed" : "planned";
}
