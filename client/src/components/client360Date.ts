type DateInput = string | Date | null | undefined;

const pad = (value: number) => String(value).padStart(2, "0");

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${year.toString().padStart(4, "0")}-${pad(month)}-${pad(day)}`;
}

function parseDateParts(value: DateInput): { year: number; month: number; day: number } | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return { year: value.getFullYear(), month: value.getMonth() + 1, day: value.getDate() };
  }

  const raw = String(value ?? "").trim();
  if (!raw) return null;

  const roc = raw.match(/^(?:民國\s*)?(\d{1,3})\s*(?:年|[./-])\s*(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})\s*日?$/);
  if (roc && raw.includes("民國")) {
    return { year: Number(roc[1]) + 1911, month: Number(roc[2]), day: Number(roc[3]) };
  }

  const yearFirst = raw.match(/^(\d{4})\s*(?:年|[./-])\s*(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})\s*日?$/);
  if (yearFirst) {
    return { year: Number(yearFirst[1]), month: Number(yearFirst[2]), day: Number(yearFirst[3]) };
  }

  const slashOrDash = raw.match(/^(\d{1,3})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (slashOrDash) {
    const year = Number(slashOrDash[1]);
    return {
      year: year < 1000 ? year + 1911 : year,
      month: Number(slashOrDash[2]),
      day: Number(slashOrDash[3]),
    };
  }

  return null;
}

export function parseBirthDate(value: DateInput): string | null {
  const parts = parseDateParts(value);
  return parts ? toIsoDate(parts.year, parts.month, parts.day) : null;
}

export function formatRocDate(value: DateInput): string {
  const iso = parseBirthDate(value);
  if (!iso) return "";
  const [year, month, day] = iso.split("-").map(Number);
  return `民國${year - 1911}年${pad(month)}月${pad(day)}日`;
}
