# Guitarsheetai

I don't have a website yet. This is what I want to build first: A web app people sign in to.

Ask me what you need to know about my business before you start.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://guitarsheetai.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/fd089c75-dc45-5619-b81a-cfb8d3b5fb8d).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## 本地智能识谱（开发分支）

- 上传 JPG / PNG / PDF，使用 **Dolce** 的本地 WebAssembly OMR 引擎识别，图片与 PDF 在 Web Worker 内处理，不发送到外部服务。
- 也可直接导入 MusicXML。
- 识别到的主旋律、歌词、和弦和原始 TAB 转换成统一的四分音符拍位模型。未识别出原始吉他 TAB 的小节会按已识别和弦生成基础练习扫弦，或按旋律生成指法；不冒充原谱。
- 同一时间轴驱动和弦、六线谱、简谱、歌词的渲染和播放。手机端横向滚动。
- OMR 不保证准确识别复杂/低清晰度谱面，需对照原始文件；多声部只取主旋律与吉他、反复和跳转按书面顺序试听。并不支持音频识谱。
- 首次识谱需要加载本地静态资源（约 40 MB），移动端性能依设备而异。

### Third-party OMR
Dolce — https://github.com/lodebar2026/dolce (MIT, copyright 2026 lodebar2026).
The OMR WASM loader and compiled binaries are from the project's published browser assets at https://lodebar2026.github.io/dolce/redist/omr/ (retrieved 2026-12-25); OCR model files from repository revision 394241e. The integration worker is adapted from Dolce's `src/omrrust/worker.ts`. See `public/redist/DOLCE-LICENSE.txt` and accompanying third-party license notices.
PaddleOCR (https://github.com/PaddlePaddle/PaddleOCR, Apache-2.0) provides OCR models. PDFium (https://github.com/bblanchon/pdfium-binaries and https://pdfium.googlesource.com/pdfium/) provides PDF decoding.
