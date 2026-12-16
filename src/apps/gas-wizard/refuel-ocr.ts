export type ReceiptValues = {
  liters?: number;
  unitPrice?: number;
  total?: number;
};

function parseLocalizedNumber(raw: string): number | undefined {
  let value = raw.replace(/[^\d.,]/g, '');
  if (!value || !/\d/.test(value)) return undefined;
  const comma = value.lastIndexOf(',');
  const dot = value.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    const decimalSeparator = comma > dot ? ',' : '.';
    const thousandsSeparator = decimalSeparator === ',' ? '.' : ',';
    value = value.split(thousandsSeparator).join('').replace(decimalSeparator, '.');
  } else if (comma >= 0 || dot >= 0) {
    const separator = comma >= 0 ? ',' : '.';
    const parts = value.split(separator);
    const trailingDigits = parts.at(-1)?.length ?? 0;
    if (parts.length > 2) {
      const decimal = trailingDigits > 0 && trailingDigits <= 2 ? parts.pop() : undefined;
      value = parts.join('') + (decimal ? `.${decimal}` : '');
    } else if (trailingDigits === 3) {
      value = parts.join('');
    } else {
      value = value.replace(separator, '.');
    }
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function firstMatch(text: string, patterns: RegExp[]): number | undefined {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const parsed = parseLocalizedNumber(match[1]);
      if (parsed != null) return parsed;
    }
  }
  return undefined;
}

export function parseFuelReceipt(text: string): ReceiptValues {
  const normalized = text.replace(/\s+/g, ' ').toUpperCase();
  const liters = firstMatch(normalized, [
    /([\d.,]+)\s*(?:LITROS?|LTS?\.?)(?![A-Z])/,
    /(?:LITROS?|LTS?\.?|VOLUMEN|CANTIDAD)\s*[:=\-]?\s*([\d.,]+)/,
  ]);
  const unitPrice = firstMatch(normalized, [
    /(?:PRECIO(?:\s+UNITARIO)?|P\.?\s*UNIT\.?|PRECIO\s*\/\s*L|P\s*\/\s*L|\$\s*\/\s*L)\s*[:=\-]?\s*\$?\s*([\d.,]+)/,
    /\$?\s*([\d.,]+)\s*(?:\/\s*L|POR\s+LITRO)/,
  ]);
  const total = firstMatch(normalized, [
    /(?:TOTAL(?:\s+A\s+PAGAR)?|IMPORTE|PAGO\s+TOTAL)\s*[:=\-]?\s*\$?\s*([\d.,]+)/,
  ]);
  return { liters, unitPrice, total };
}

export function parseOdometer(text: string): number | undefined {
  const normalized = text.replace(/\s+/g, ' ').toUpperCase();
  const labeled = firstMatch(normalized, [
    /(?:ODOMETRO|ODOMETER|KILOMETRAJE|ODO|TOTAL\s+KM|KM)\s*[:=\-]?\s*([\d.,]+)/,
    /([\d.,]+)\s*(?:KM|KMS|KILOMETROS?)(?![A-Z])/,
  ]);
  if (labeled != null && labeled >= 100) return Math.round(labeled);

  // Dashboards often show only the number, with no “km” label. Use the longest
  // plausible reading and ask the driver to verify it before saving.
  const candidates = [...normalized.matchAll(/\b\d[\d,. ]{2,9}\d\b/g)]
    .map(([candidate]) => parseLocalizedNumber(candidate.replace(/\s/g, '')))
    .filter((candidate): candidate is number => candidate != null && candidate >= 100);
  return candidates.length ? Math.round(Math.max(...candidates)) : undefined;
}
