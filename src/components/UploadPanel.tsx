import { useEffect, useRef, useState } from "react";
import { FileText, Info, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ACCEPTED = ["image/jpeg", "image/png", "application/pdf"];

interface Uploaded {
  name: string;
  type: string;
  url: string;
}

export function UploadPanel() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Uploaded | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const url = file?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const accept = (picked: File | undefined) => {
    if (!picked) return;
    if (!ACCEPTED.includes(picked.type)) {
      setError("请选择 JPG、PNG 或 PDF 格式的文件。");
      return;
    }
    setError("");
    setFile({ name: picked.name, type: picked.type, url: URL.createObjectURL(picked) });
  };

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft" aria-labelledby="upload-title">
      <h2 id="upload-title" className="text-base font-semibold text-foreground">
        你的乐谱
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">上传 JPG、PNG 或 PDF 即可预览。</p>

      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.pdf"
        className="sr-only"
        aria-label="上传乐谱"
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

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
            dragging ? "border-primary bg-secondary" : "border-border hover:border-primary/50 hover:bg-secondary/60",
          )}
        >
          <span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Upload className="size-5" />
          </span>
          <span className="text-sm font-semibold text-foreground">拖入文件，或点击选择</span>
          <span className="text-xs text-muted-foreground">JPG、PNG 或 PDF</span>
        </button>
      ) : (
        <div className="mt-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
              <FileText className="size-4 shrink-0 text-primary" />
              <span className="truncate" data-testid="uploaded-name">{file.name}</span>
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
          <span className="font-semibold">目前暂不支持自动识别。</span>文件仅在此处预览，不会上传，全程留在你的设备上。下方互动乐谱展示的是内置示例曲目，并非对你上传内容的识别结果。
        </p>
      </div>
    </section>
  );
}
