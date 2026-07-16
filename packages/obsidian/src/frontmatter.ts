type Val = string | number | boolean | string[];

function scalar(v: string | number | boolean): string {
  if (typeof v !== "string") return String(v);
  const needsQuote =
    /[:#\[\]{}",]|^\s|\s$/.test(v) ||
    /[\n\r]/.test(v) ||
    v === "" ||
    /^-?\d+(\.\d+)?$/.test(v) ||
    /^(true|false|yes|no|null|~)$/i.test(v);
  if (!needsQuote) return v;
  const escaped = v
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r");
  return `"${escaped}"`;
}

export function serializeFrontmatter(fields: Record<string, Val>): string {
  const lines = Object.entries(fields).map(([k, v]) =>
    Array.isArray(v) ? `${k}: [${v.map(scalar).join(", ")}]` : `${k}: ${scalar(v)}`
  );
  return `---\n${lines.join("\n")}\n---\n`;
}
