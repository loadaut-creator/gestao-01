// Numeric XLSX cells use a decimal point regardless of the user's locale.
// Keep text cells untouched; only the XML numeric-cell reader uses this helper.
export function excelNumericText(value: string): string {
  return value.replace(".", ",");
}

export function percentageText(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? "—" : `${new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 2}).format(value)}%`;
}

export function excelStyledNumericText(value: string, format: string): string {
  const style = format.replace(/"[^"]*"|\\./g, "");
  return style.split("%").length === 2 && value.trim() && Number.isFinite(Number(value))
    ? `${excelNumericText(String(Number(value) * 100))}%` : excelNumericText(value);
}
