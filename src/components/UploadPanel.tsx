import { useEffect, useRef, useState } from "react";
import { FileText, Info, Upload, X, ScanLine, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { recognizeFile, type RecognitionKind, type RecognitionProgress } from "@/lib/omr";
import { convertOmr, fromMusicXml } from "@/lib/recognition";
import type { Score } from "@/lib/score";
const ACCEPTED = ["image/jpeg", "image/png", "application/pdf"];
interface Uploaded {
  file: File;
  name: string;
  type: string;
  url: string;
}
interface Props {
  onRecognized: (score: Score) => void;
  onClear: () => void;
}
const STAGES: Record<string, string> = {
  page: "分析页面",
  rows: "检测谱行",
  notes: "识别音符",
  lyrics: "对齐歌词",
  header: "识别歌曲信息",
  spans: "识别音乐符号",
  beats: "整理时值",
  assemble: "整理乐谱",
};
export function UploadPanel({ onRecognized, onClear }: Props) {
  const inputRef = useRef<HTMLInputElement>(null),
    request = useRef<AbortController | null>(null);
  const [file, setFile] = useState<Uploaded | null>(null);
  const [error, setError] = useState(""),
    [dragging, setDragging] = useState(false),
    [kind, setKind] = useState<RecognitionKind>("auto");
  const [progress, setProgress] = useState<RecognitionProgress | null>(null),
    [complete, setComplete] = useState(false);
  useEffect(() => {
    const url = file?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  useEffect(() => () => request.current?.abort(), []);
  async function run(picked: File, mode: RecognitionKind) {
    request.current?.abort();
    const ctl = new AbortController();
    request.current = ctl;
    setError("");
    setComplete(false);
    setProgress({ stage: "准备本地识谱", percent: 0 });
    onClear();
    try {
      const score = /\.(musicxml|xml)$/i.test(picked.name)
        ? fromMusicXml(await picked.text(), picked.name)
        : convertOmr(
            await recognizeFile(picked, mode, ctl.signal, (p) => {
              if (!ctl.signal.aborted) setProgress(p);
            }),
            picked.name,
          );
      if (ctl.signal.aborted) return;
      onRecognized(score);
      setComplete(true);
    } catch (e) {
      if (!ctl.signal.aborted)
        setError("识谱失败：" + (e instanceof Error ? e.message : String(e)));
    } finally {
      if (request.current === ctl) {
        setProgress(null);
        request.current = null;
      }
    }
  }
  function accept(picked: File | undefined) {
    if (!picked) return;
    if (!ACCEPTED.includes(picked.type) && !/\.(jpe?g|png|pdf|musicxml|xml)$/i.test(picked.name)) {
      setError("请选择 JPG、PNG、PDF 或 MusicXML 格式的文件。");
      return;
    }
    if (picked.size > 40 * 1024 * 1024) {
      setError("文件超过 40 MB，请压缩或拆成几页后识别。");
      return;
    }
    setFile({
      file: picked,
      name: picked.name,
      type: picked.type || (/\.pdf$/i.test(picked.name) ? "application/pdf" : ""),
      url: URL.createObjectURL(picked),
    });
    void run(picked, kind);
  }
  function clear() {
    request.current?.abort();
    request.current = null;
    setFile(null);
    setProgress(null);
    setError("");
    setComplete(false);
    onClear();
  }
  function cancel() {
    request.current?.abort();
    request.current = null;
    setProgress(null);
    setError("已取消识谱，可以重新识别。");
  }
  return (
    <section
      className="rounded-2xl border bg-card p-5 shadow-soft self-start"
      aria-labelledby="upload-title"
    >
      <h2 id="upload-title" className="text-base font-semibold text-foreground">
        你的乐谱
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        上传图片或 PDF，自动识别并生成互动弹唱谱。
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.pdf,.musicxml,.xml"
        className="sr-only"
        aria-label="上传乐谱"
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <label className="mt-4 flex items-center justify-between gap-2 text-sm font-medium">
        识谱类型
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as RecognitionKind)}
          className="rounded-md border bg-card px-2 py-2 text-sm"
          disabled={!!progress}
        >
          <option value="auto">自动判断</option>
          <option value="jianpu">数字简谱</option>
          <option value="staff">五线谱 / TAB</option>
        </select>
      </label>
      {!file ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            accept(e.dataTransfer.files[0]);
          }}
          className={cn(
            "mt-4 flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors",
            dragging
              ? "border-primary bg-secondary"
              : "border-border hover:border-primary/50 hover:bg-secondary/60",
          )}
        >
          <span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Upload className="size-5" />
          </span>
          <span className="text-sm font-semibold text-foreground">拖入文件，或点击选择</span>
          <span className="text-xs text-muted-foreground">JPG、PNG、PDF、MusicXML</span>
        </button>
      ) : (
        <div className="mt-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <FileText className="size-4 shrink-0 text-primary" />
              <span className="truncate" data-testid="uploaded-name">
                {file.name}
              </span>
            </p>
            <Button variant="ghost" size="sm" onClick={clear}>
              <X className="size-4" /> 移除
            </Button>
          </div>
          <div className="mt-3 overflow-hidden rounded-xl border bg-secondary">
            {file.type === "application/pdf" ? (
              <iframe src={file.url} title={`预览：${file.name}`} className="h-80 w-full bg-card" />
            ) : /\.(musicxml|xml)$/i.test(file.name) ? (
              <p className="p-4 text-sm text-muted-foreground">MusicXML 乐谱文件</p>
            ) : (
              <img
                src={file.url}
                alt={`预览：${file.name}`}
                className="max-h-96 w-full object-contain"
              />
            )}
          </div>
          {progress ? (
            <div className="mt-3 space-y-2" role="status">
              <div className="flex items-center gap-2 text-sm">
                <LoaderCircle className="size-4 animate-spin" />{" "}
                {STAGES[progress.stage] ?? progress.stage}…
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${Math.max(4, progress.percent)}%` }}
                />
              </div>
              <Button variant="outline" size="sm" className="w-full" onClick={cancel}>
                取消识谱
              </Button>
            </div>
          ) : (
            <>
              <Button size="sm" className="mt-3 w-full" onClick={() => void run(file.file, kind)}>
                <ScanLine className="size-4" />
                {complete ? "重新识谱" : "开始识谱"}
              </Button>
              {complete && (
                <p className="mt-2 text-xs font-medium text-emerald-700" role="status">
                  识谱完成，请在右侧核对并播放。
                </p>
              )}
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            className="mt-2 w-full"
            onClick={() => inputRef.current?.click()}
          >
            换一个文件
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-3 rounded-xl bg-secondary p-3.5 text-sm text-secondary-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>
          基于 Dolce
          本地识谱引擎，文件不会上传。首次使用需加载模型；复杂伴奏和识谱结果请对照原图核验。
        </p>
      </div>
    </section>
  );
}
