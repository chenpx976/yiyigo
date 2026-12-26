import loader from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs?url";
import runtime from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url";
import type { Advice, Level } from "./kata";
import { Go } from "./engine";

declare const __ENGINE_BYTES__: Record<string, number>;
const base = new URL(import.meta.env.BASE_URL, document.baseURI);
const button = document.querySelector<HTMLButtonElement>("#engine-download")!;
const state = document.getElementById("engine-state")!;
const error = document.getElementById("engine-error")!;
const progress =
  document.querySelector<HTMLProgressElement>("#engine-progress")!;

let generation = 0;
let selected: Level = "local";
const failures = new Map<Level, string>();
export function reportEngineError(message?: string, model: Level = selected) {
  if (!message) {
    failures.delete(model);
    return;
  }
  if (model === "local") return;
  failures.set(model, message);
  if (model !== selected) return;
  generation++;
  error.textContent =
    (navigator.onLine ? "" : "网络已断开，请联网后重试。\n") + message;
  if (!button.disabled) button.textContent = "重试下载";
}

function files(model: string) {
  return [
    {
      name: "运行库",
      size: __ENGINE_BYTES__.loader,
      url: new URL(loader, document.baseURI).href,
    },
    {
      name: "计算核心",
      size: __ENGINE_BYTES__.runtime,
      url: new URL(runtime, document.baseURI).href,
    },
    {
      name: "模型 " + model,
      size: __ENGINE_BYTES__[model],
      url: new URL("ai/g170-" + model + "-v2.onnx", base).href,
    },
  ];
}

async function download(cache: Cache, model: string, retry: boolean) {
  const resources = files(model);
  const total = resources.reduce((sum, file) => sum + file.size, 0);
  let completed = 0;
  for (const file of resources) {
    const show = (bytes: number) => {
      const received = completed + bytes;
      progress.value = Math.min(99, Math.floor((100 * received) / total));
      state.textContent =
        file.name +
        " · " +
        progress.value +
        "% · " +
        (received / 1e6).toFixed(1) +
        " / " +
        (total / 1e6).toFixed(1) +
        " MB";
    };
    show(0);
    try {
      if (!retry && (await cache.match(file.url, { ignoreVary: true }))) {
        completed += file.size;
        continue;
      }
      const response = await fetch(file.url, {
        cache: "reload",
        signal: AbortSignal.timeout(120000),
      });
      if (!response.ok || !response.body)
        throw Error("HTTP " + response.status + " " + response.statusText);
      if (response.headers.get("content-type")?.includes("text/html"))
        throw Error("服务器返回了网页，请检查文件地址");
      const reader = response.body.getReader();
      let received = 0;
      const chunks: BlobPart[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        show(received);
      }
      if (!received || (import.meta.env.PROD && received !== file.size))
        throw Error("文件下载不完整");
      const type = file.url.endsWith(".mjs")
        ? "text/javascript"
        : file.url.endsWith(".wasm")
          ? "application/wasm"
          : "application/octet-stream";
      await cache.put(file.url, new Response(new Blob(chunks, { type })));
      completed += file.size;
    } catch (e) {
      throw Error(file.name + " 下载或保存失败 · " + String(e));
    }
  }
  progress.value = 100;
}

// A real inference checks that the selected network works, even when fallback succeeds.
function verify(worker: Worker, model: string) {
  return new Promise<string>((resolve, reject) => {
    const alarm = setTimeout(() => reject(Error("引擎验证超时")), 45000);
    worker.onerror = (e) => {
      clearTimeout(alarm);
      reject(Error(e.message || "无法启动引擎"));
    };
    worker.onmessage = ({
      data,
    }: MessageEvent<Advice & { error?: string }>) => {
      clearTimeout(alarm);
      if (data.engine !== model || data.error)
        reject(Error(data.error || data.warning || "引擎验证失败"));
      else resolve(data.backend ?? "");
    };
    worker.postMessage({
      id: 0,
      depth: "quick",
      level: model,
      base: base.href,
      position: new Go(9),
    });
  });
}

export function setupEngineDownload(
  take: () => Worker,
  release: (worker: Worker) => void,
) {
  const cacheKey = "yiyigo:" + base.href + ":engine-v1";

  const options =
    document.querySelector<HTMLFieldSetElement>("#engine-options")!;
  const tabs = document.querySelectorAll<HTMLButtonElement>(
    '#settings-tabs button:not([data-section="general"])',
  );
  async function refresh(model: Level) {
    if (button.disabled) return;
    selected = model;
    const id = ++generation;
    progress.hidden = true;
    error.textContent = "";
    button.hidden = model === "local" || model === "rave";
    button.textContent = "下载引擎";
    state.textContent =
      model === "rave"
        ? "内置蒙特卡洛模拟，无需下载。思考越深，模拟次数越多。"
        : button.hidden
          ? "本地规则无需下载。"
          : "";
    if (button.hidden) return;
    const mb = files(model).reduce((s, f) => s + f.size, 0) / 1e6;
    state.textContent =
      "KataGo " + model + " · 含运行库约 " + mb.toFixed(1) + " MB";
    if (failures.has(model))
      return reportEngineError(failures.get(model), model);
    if (!("caches" in window)) return;
    try {
      if (!(await caches.has(cacheKey))) return;
      const cache = await caches.open(cacheKey);
      const hits = await Promise.all(
        files(model).map((f) => cache.match(f.url, { ignoreVary: true })),
      );
      if (id === generation && hits.every(Boolean)) {
        button.textContent = "验证引擎";
        state.textContent = "KataGo " + model + " 文件已保存";
      }
    } catch (e) {
      if (id === generation) reportEngineError(String(e));
    }
  }
  button.onclick = async () => {
    generation++;
    const model = selected,
      retry = !!error.textContent;
    button.disabled = options.disabled = true;
    tabs.forEach(
      (tab) => (tab.disabled = tab.getAttribute("aria-pressed") !== "true"),
    );
    button.textContent = "准备中…";
    error.textContent = "";
    progress.hidden = false;
    progress.value = 0;
    let worker: Worker | undefined;
    try {
      if (!("caches" in window))
        throw Error("浏览器不支持离线保存，请使用 HTTPS 并允许网站存储");
      await download(await caches.open(cacheKey), model, retry);
      state.textContent = "下载完成，正在验证 KataGo " + model + "…";
      worker = take();
      const backend = await verify(worker, model);
      release(worker);
      error.textContent = "";
      failures.delete(model);
      state.textContent = "KataGo " + model + " 已保存，试算通过 · " + backend;
      button.textContent = "验证引擎";
    } catch (e) {
      worker?.terminate();
      state.textContent = "KataGo " + model + " 未就绪";
      reportEngineError(String(e));
      button.textContent = "重试下载";
    } finally {
      button.disabled = options.disabled = false;
      tabs.forEach((tab) => (tab.disabled = false));
    }
  };
  return refresh;
}
