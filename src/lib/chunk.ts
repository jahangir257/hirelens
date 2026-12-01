/** Splits text into ~900 char chunks on paragraph/line boundaries with a small overlap. */
export function chunkText(text: string, size = 900, overlap = 150): string[] {
  const lines = text.replace(/\r/g, "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const line of lines) {
    if ((cur + "\n" + line).length > size && cur) {
      chunks.push(cur);
      cur = cur.slice(-overlap) + "\n" + line;
    } else {
      cur = cur ? cur + "\n" + line : line;
    }
    while (cur.length > size * 1.5) {
      chunks.push(cur.slice(0, size));
      cur = cur.slice(size - overlap);
    }
  }
  if (cur.trim()) chunks.push(cur);
  return chunks;
}
