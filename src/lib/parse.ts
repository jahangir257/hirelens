import mammoth from "mammoth";

export async function extractText(fileName: string, buf: Buffer): Promise<string> {
  const ext = fileName.toLowerCase().split(".").pop();
  let text = "";
  if (ext === "pdf") {
    // import the inner module to avoid pdf-parse's debug-mode file read
    const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
    text = (await pdfParse(buf)).text;
  } else if (ext === "docx") {
    text = (await mammoth.extractRawText({ buffer: buf })).value;
  } else if (ext === "txt" || ext === "md") {
    text = buf.toString("utf8");
  } else {
    throw new Error("Unsupported file type. Use PDF, DOCX or TXT.");
  }
  text = text.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").trim();
  if (text.length < 30) throw new Error("No readable text found (scanned PDF?).");
  return text;
}
