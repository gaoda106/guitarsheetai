import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, FileText, Info, Loader2, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DOLCE_URL,
  FORMAT_LABELS,
  SCORE_FILE_ACCEPT,
  classifyUpload,
  importScoreFile,
  type ScoreImportFormat,
} from "@/lib/importers";
import { cn } from "@/lib/utils";
import type { Score } from "@/lib/score";

interface Uploaded {
  name: string;
  type: string;
  url: string;
}

interface ImportedInfo {
  fileName: string;
  title: string;
  format: ScoreImportFormat;
  noteCount: number;
}

interface Props {
  onImported?: (score: Score, format: ScoreImportFormat) => void;
}

const FILE_ACCEPT = `.jpg,.jpeg,.png,.webp,.pdf,${SCORE_FILE_ACCEPT}`;

export function UploadPanel({ onImported }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Uploaded | null>(null);
  const [imported, setImported] = useState<ImportedInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const url = file?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const accept = async (picked: File | undefined) => {
    if (!picked || loading) return;
    const kind = classifyUpload(picked.name, picked.type);
    setError("");

    if (kind === "image" || kind === "pdf") {
      setImported(null);
      setFile({
        name: picked.name,
        type: kind === "pdf" ? "application/pdf" : picked.type || "image/*",
        url: URL.createObjectURL(picked),
      });
      return;
    }

    setFile(null);

    if (kind === "guitarpro") {
      setImported(null);
      setError(
        "Guitar Pro 文件（.gp / .gp3–.gp5 / .gpx）暂不能直接解析：请点下方“打开悦谱识谱”，在悦谱中打开后导出 MusicXML 或 MIDI，再把导出的文件拖到这里。",
      );
      return;
    }
    if (kind === "unsupported") {
      setImported(null);
      setError(
        "暂不支持这种文件。可导入 MusicXML（.xml/.musicxml/.mxl）、MIDI（.mid/.midi）、ABC（.abc）、JPWABC（.jpwabc）；图片或 PDF 请先用悦谱识谱。",
      );
      return;
    }

    setLoading(true);
    try {
      const { score, format } = await importScoreFile(picked);
      const noteCount = score.measures.reduce((sum, m) => sum + m.notes.filter((n) => !n.rest).length, 0);
      setImported({ fileName: picked.name, title: score.title, format, noteCount });
      onImported?.(score, format);
    } catch (err) {
      setImported(null);
      setError(err instanceof Error ? `解析失败：${err.message}` : "解析失败，请确认文件内容是否完整。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft" aria-labelledby="upload-title">
      <h2 id="upload-title" className="text-base font-semibold text-foreground">
        导入乐谱
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        拖入 MusicXML、MIDI、ABC 或 JPWABC 文件，立刻生成可播放的互动谱面。
      </p>

      <input
        ref={inputRef}
        type="file"
        accept={FILE_ACCEPT}
        className="sr-only"
        aria-label="导入乐谱文件"
        onChange={(e) => {
          void accept(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {!file ? (
        <>
          <button
            type="button"
            disabled={loading}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void accept(e.dataTransfer.files[0]);
            }}
            className={cn(
              "mt-4 flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
              dragging ? "border-primary bg-secondary" : "border-border hover:border-primary/50 hover:bg-secondary/60",
              loading && "cursor-wait opacity-70",
            )}
          >
            <span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground">
              {loading ? <Loader2 className="size-5 animate-spin" /> : <Upload className="size-5" />}
            </span>
            <span className="text-sm font-semibold text-foreground">
              {loading ? "正在解析乐谱…" : "拖入文件，或点击选择"}
            </span>
            <span className="text-xs text-muted-foreground">
              MusicXML(.xml/.musicxml/.mxl) · MIDI(.mid) · ABC · JPWABC · 图片 / PDF
            </span>
          </button>

          {loading && (
            <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => inputRef.current?.click()}>
              换一个更小的文件试试
            </Button>
          )}
        </>
      ) : (
        <div className="mt-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
              <FileText className="size-4 shrink-0 text-primary" />
              <span className="truncate" data-testid="uploaded-name">
                {file.name}
              </span>
            </p>
            <Button variant="ghost" size="sm" onClick={() => setFile(null)}>
              <X className="size-4" /> 移除
            </Button>
          </div>
          <div className="mt-3 overflow-hidden rounded-xl border bg-secondary">
            {file.type === "application/pdf" ? (
              <iframe src={file.url} title={`预览：${file.name}`} className="h-80 w-full bg-card" />
            ) : (
              <img src={file.url} alt={`预览：${file.name}`} className="max-h-96 w-full object-contain" />
            )}
          </div>
          <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => inputRef.current?.click()}>
            换一个文件
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">
            已预览原图。下一步：点下方“打开悦谱识谱”，识别完成后导出 MusicXML 或 MIDI，再把导出的文件拖到这里，即可生成右侧那样的互动谱。
          </p>
        </div>
      )}

      {imported && (
        <div className="mt-3 flex gap-2.5 rounded-xl border border-primary/30 bg-secondary p-3.5 text-sm text-secondary-foreground">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="font-semibold text-foreground">
              已生成互动谱：《{imported.title}》
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {FORMAT_LABELS[imported.format]} · {imported.noteCount} 个音符 · 来自 {imported.fileName}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">已自动切换到右侧谱面，可以直接播放、跟弹。</p>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <div className="mt-4 rounded-xl bg-secondary p-3.5 text-sm text-secondary-foreground">
        <div className="flex gap-3">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            <span className="font-semibold">图片 / PDF 自动识谱：</span>
            浏览器内暂不带光学识谱引擎，这一步借用开源项目悦谱（Dolce）完成，识别五线谱、简谱和吉他 TAB 后导出 MusicXML / MIDI，再拖回本页即可。
          </p>
        </div>
        <ol className="mt-2 list-decimal space-y-1 pl-8 text-xs text-muted-foreground">
          <li>点下方按钮打开悦谱（网页版，免费，文件不上传服务器）。</li>
          <li>上传图片或 PDF 完成识谱，检查后可导出 MusicXML 或 MIDI。</li>
          <li>把导出的文件拖回本页，自动生成互动谱；Guitar Pro 文件同样可先用悦谱打开再导出。</li>
        </ol>
        <a
          href={DOLCE_URL}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90"
        >
          <ExternalLink className="size-4" /> 打开悦谱识谱（免费网页版）
        </a>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          所有文件解析都在你的浏览器本地完成，不会上传。
        </p>
      </div>
    </section>
  );
}