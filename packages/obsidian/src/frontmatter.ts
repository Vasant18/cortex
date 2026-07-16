type Val = string | number | boolean | string[];

function scalar(v: string | number | boolean): string {
  if (typeof v !== "string") return String(v);
  return /[:#\[\]{}",]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '\\"')}"` : v;
}

export function serializeFrontmatter(fields: Record<string, Val>): string {
  const lines = Object.entries(fields).map(([k, v]) =>
    Array.isArray(v) ? `${k}: [${v.map(scalar).join(", ")}]` : `${k}: ${scalar(v)}`
  );
  return `---\n${lines.join("\n")}\n---\n`;
}
