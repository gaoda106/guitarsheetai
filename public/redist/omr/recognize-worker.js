// Adapted from Dolce's browser OMR worker (MIT); see ../DOLCE-LICENSE.txt.
// The worker operates on uploaded bytes locally, never sends them to a server.
import init, * as omr from "./dolce_omr_wasm.js";
const fetchBytes = async (url) => {
  const res = await fetch(new URL(url, import.meta.url));
  if (!res.ok) throw new Error("识谱资源加载失败：" + url + " (" + res.status + ")");
  return new Uint8Array(await res.arrayBuffer());
};
function loadPdfium() {
  return new Promise(async (resolve, reject) => {
    try {
      const response = await fetch(new URL("./pdfium.js", import.meta.url));
      if (!response.ok) throw new Error("PDFium 加载失败");
      const text = (await response.text()) + "\n;Module.__wasmExports=()=>wasmExports;";
      const Module = {
        locateFile: p => new URL(p, import.meta.url).href,
        onRuntimeInitialized() {
          Module.wasmExports = Module.__wasmExports();
          Module._PDFium_Init ??= Module._FPDF_InitLibrary;
          resolve(Module);
        },
        onAbort: e => reject(new Error(String(e))),
      };
      new Function("Module", text)(Module);
    } catch (e) { reject(e); }
  });
}
self.onmessage = async ({data}) => {
  let doc;
  try {
    self.postMessage({stage:"加载识谱引擎",percent:0});
    const local = await init({module_or_path:new URL("./dolce_omr_wasm_bg.wasm", import.meta.url)});
    if (data.pdf) {
      const pdfium = await loadPdfium();
      if (!omr.initialize_pdfium_render(pdfium, local, false)) throw new Error("PDF 引擎初始化失败");
      omr.set_pdfium_module(pdfium);
    }
    const [rec,det,dict] = await Promise.all([
      fetchBytes("../ocr/ch_PP-OCRv6_small_rec_infer.onnx"),
      fetchBytes("../ocr/ch_PP-OCRv4_det_infer.onnx"),
      fetchBytes("../ocr/ppocrv6_dict.txt"),
    ]);
    omr.load_ocr(rec,det,new TextDecoder().decode(dict));
    const bytes = new Uint8Array(data.bytes);
    const packed = new Uint8Array(bytes.length+8);
    const view = new DataView(packed.buffer);
    view.setUint32(0,1,true); view.setUint32(4,bytes.length,true); packed.set(bytes,8);
    doc = omr.OmrDoc.open(packed);
    self.postMessage({stage:"分析谱面",percent:5});
    const result = JSON.parse(doc.recognize(JSON.stringify({kind:data.kind,pages:[],title:null}), (done,total,stage)=>{
      self.postMessage({stage,percent:Math.min(99,Math.round(done/Math.max(1,total)*100))});
      return false;
    }));
    self.postMessage({result});
  } catch (e) { self.postMessage({error:e instanceof Error ? e.message : String(e)}); }
  finally { doc?.free(); }
};
