// Cache only verified chunks under private keys. The worker sees the canonical
// URL only after the complete model has been published atomically.
export const chunkSize = 2 * 1024 * 1024;
export async function saveModel(
  cache: Cache,
  url: string,
  size: number,
  hashes: string[],
  progress: (n: number) => void,
) {
  const parts: Blob[] = [];
  const key = (i: number) => url + "?part=" + i + "-" + hashes[i];
  const digest = async (bytes: ArrayBuffer) =>
    Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("");
  let offset = 0;
  while (offset < size) {
    const hit = await cache.match(key(parts.length));
    if (!hit) break;
    const blob = await hit.blob();
    if (
      blob.size !== Math.min(chunkSize, size - offset) ||
      (await digest(await blob.arrayBuffer())) !== hashes[parts.length]
    )
      break;
    offset += blob.size;
    parts.push(blob);
  }
  progress(offset);
  if (offset < size) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () => controller.abort(Error("连续 30 秒没有收到数据")),
        30000,
      );
    };
    arm();
    try {
      const response = await fetch(url, {
        cache: "reload",
        priority: "low",
        headers: offset ? { Range: "bytes=" + offset + "-" } : {},
        signal: controller.signal,
      });
      if (!response.body || ![200, 206].includes(response.status))
        throw Error("HTTP " + response.status);
      if (response.status === 206) {
        if (
          response.headers.get("Content-Range") !==
          "bytes " + offset + "-" + (size - 1) + "/" + size
        )
          throw Error("服务器返回的分段范围不匹配");
      } else if (offset) {
        // Some CDNs ignore Range. Never append a full response to a prefix.
        offset = 0;
        parts.length = 0;
        progress(0);
      }
      const reader = response.body.getReader();
      const buffer = new Uint8Array(chunkSize);
      let used = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        arm();
        if (offset + used + value.length > size) throw Error("模型长度异常");
        for (let i = 0; i < value.length; ) {
          const count = Math.min(value.length - i, chunkSize - used);
          buffer.set(value.subarray(i, i + count), used);
          used += count;
          i += count;
          if (used === chunkSize || offset + used === size) {
            const block = buffer.slice(0, used);
            if ((await digest(block.buffer)) !== hashes[parts.length])
              throw Error("模型分块校验失败");
            const blob = new Blob([block]);
            await cache.put(key(parts.length), new Response(blob));
            parts.push(blob);
            offset += used;
            used = 0;
          }
        }
        progress(offset + used);
      }
      if (offset !== size) throw Error("文件下载不完整");
    } finally {
      clearTimeout(timer!);
      controller.abort();
    }
  }
  await cache.put(
    url,
    new Response(new Blob(parts, { type: "application/octet-stream" }), {
      headers: { "Content-Length": String(size) },
    }),
  );
  await Promise.allSettled(parts.map((_, i) => cache.delete(key(i))));
}
