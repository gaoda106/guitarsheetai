// Entry point for "upload a sheet-music file -> interactive score".
// Images / PDFs still need OMR: we point users to Dolce (悦谱, MIT) for
// recognition and take over again when they drag the exported MusicXML/MIDI in.

import type { Score } from "@/lib/score";
import { decodeText } from "./common";
import { parseMusicXml } from "./musicxml";
import { parseAbc } from "./abc";
import { parseMidi } from "./midi";
import { parseJpwabc } from "./jpwabc";

export type ScoreImportFormat = "musicxml" | "abc" | "midi" | "jpwabc";
export type UploadKind = ScoreImportFormat | "image" | "pdf" | "guitarpro" | "unsupported";

export const DOLCE_URL = "https://lodebar2026.github.io/dolce/";
export const SCORE_FILE_ACCEPT = ".xml,.musicxml,.mxl,.abc,.jpwabc,.mid,.midi,.kar,.gp,.gp3,.gp4,.gp5,.gpx";

export const FORMAT_LABELS: Record<ScoreImportFormat, string> = {
  musicxml: "MusicXML",
  abc: "ABC",
  midi: "MIDI",
  jpwabc: "JPWABC",
};

function extOf(fileName: string): string {
  const m = /\.([^.]+)$/.exec(fileName.toLowerCase());
  return m?.[1] ?? "";
}

export function classifyUpload(fileName: string, mime = ""): UploadKind {
  const ext = extOf(fileName);
  if (["jpg", "jpeg", "png", "webp", "bmp"].includes(ext) || mime.startsWith("image/")) return "image";
  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (["xml", "musicxml", "mxl"].includes(ext)) return "musicxml";
  if (ext === "abc") return "abc";
  if (["mid", "midi", "kar"].includes(ext)) return "midi";
  if (["jpwabc", "jpw"].includes(ext)) return "jpwabc";
  if (["gp", "gp3", "gp4", "gp5", "gpx", "gp6"].includes(ext)) return "guitarpro";
  return "unsupported";
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const copy = new Uint8Array(data);
  const stream = new Blob([copy.buffer]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Pull the MusicXML entry out of a compressed .mxl archive. */
async function extractMxl(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return decodeText(buffer);
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const entries = new Map<string, { method: number; compSize: number; localOff: number }>();
  for (let k = 0; k < count; k++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOff = view.getUint32(p + 42, true);
    const name = new TextDecoder("utf-8").decode(bytes.subarray(p + 46, p + 46 + nameLen));
    entries.set(name, { method, compSize, localOff });
    p += 46 + nameLen + extraLen + commentLen;
  }

  const readEntry = async (name: string): Promise<Uint8Array | null> => {
    const e = entries.get(name);
    if (!e) return null;
    const lp = e.localOff;
    const localNameLen = view.getUint16(lp + 26, true);
    const localExtraLen = view.getUint16(lp + 28, true);
    const start = lp + 30 + localNameLen + localExtraLen;
    const data = bytes.subarray(start, start + e.compSize);
    if (e.method === 0) return data;
    if (e.method === 8) return inflateRaw(data);
    throw new Error("不支持的 .mxl 压缩方式");
  };

  let scorePath = "";
  const containerBytes = await readEntry("META-INF/container.xml");
  if (containerBytes) {
    const containerXml = decodeText(new Uint8Array(containerBytes).buffer);
    const m = /full-path="([^"]+)"/.exec(containerXml);
    if (m) scorePath = m[1] ?? "";
  }
  if (!scorePath) {
    for (const name of entries.keys()) {
      if (name.toLowerCase().endsWith(".xml") && !name.startsWith("META-INF/")) {
        scorePath = name;
        break;
      }
    }
  }
  if (!scorePath) throw new Error("没有在 .mxl 压缩包里找到乐谱 XML");
  const scoreBytes = await readEntry(scorePath);
  if (!scoreBytes) throw new Error("没有在 .mxl 压缩包里找到乐谱 XML");
  return decodeText(new Uint8Array(scoreBytes).buffer);
}

export interface ImportedScore {
  score: Score;
  format: ScoreImportFormat;
}

export async function importScoreFile(file: File): Promise<ImportedScore> {
  const kind = classifyUpload(file.name, file.type);
  if (kind === "image" || kind === "pdf") {
    throw new Error("图片 / PDF 需要先识谱：请点“打开悦谱识谱”，识别后导出 MusicXML 或 MIDI 再拖进来。");
  }
  if (kind === "guitarpro") {
    throw new Error("Guitar Pro 文件请先用悦谱打开并导出 MusicXML / MIDI，再把导出的文件拖到这里。");
  }
  if (kind === "unsupported") {
    throw new Error("暂不支持这种文件。支持 MusicXML(.xml/.musicxml/.mxl)、ABC、MIDI、JPWABC。");
  }

  const id = `import-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const buffer = await file.arrayBuffer();

  if (kind === "musicxml") {
    const text = file.name.toLowerCase().endsWith(".mxl") ? await extractMxl(buffer) : decodeText(buffer);
    return { score: parseMusicXml(text, file.name, id), format: kind };
  }
  if (kind === "abc") {
    return { score: parseAbc(decodeText(buffer), file.name, id), format: kind };
  }
  if (kind === "jpwabc") {
    return { score: parseJpwabc(decodeText(buffer), file.name, id), format: kind };
  }
  return { score: parseMidi(buffer, file.name, id), format: kind };
}