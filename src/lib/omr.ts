import type { OmrResult } from "./recognition";
export type RecognitionKind = "auto" | "jianpu" | "staff";
export type RecognitionProgress = { stage: string; percent: number };
export function recognizeFile(
  file: File,
  kind: RecognitionKind,
  signal: AbortSignal,
  onProgress: (p: RecognitionProgress) => void,
): Promise<OmrResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("已取消", "AbortError"));
      return;
    }
    const worker = new Worker(
      new URL(
        "redist/omr/recognize-worker.js",
        new URL(import.meta.env.BASE_URL, window.location.origin),
      ),
      { type: "module" },
    );
    const cleanup = () => {
      worker.terminate();
      signal.removeEventListener("abort", cancel);
    };
    const cancel = () => {
      cleanup();
      reject(new DOMException("已取消", "AbortError"));
    };
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.result) {
        cleanup();
        resolve(data.result as OmrResult);
      } else if (data.error) {
        cleanup();
        reject(new Error(String(data.error)));
      } else onProgress({ stage: String(data.stage), percent: Number(data.percent) });
    };
    worker.onerror = (e) => {
      cleanup();
      reject(new Error(e.message || "识谱引擎启动失败，请刷新页面后重试。"));
    };
    file
      .arrayBuffer()
      .then((bytes) => {
        if (!signal.aborted)
          worker.postMessage(
            { bytes, kind, pdf: file.type === "application/pdf" || /\.pdf$/i.test(file.name) },
            [bytes],
          );
      })
      .catch((e) => {
        cleanup();
        reject(e);
      });
  });
}
