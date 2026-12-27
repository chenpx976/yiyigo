import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";

const reference = JSON.parse(
  readFileSync("tests/reference/katago-v7.json", "utf8"),
);
// Attach the probe only in this test server. Use the application's model
// loader, batching and result decoder without PUCT's top-12 pruning.
const probe = `
self.onmessage=async ({data:{model,base,positions}})=>{
 try{
  const {session,backend}=await load(model,base,60000);
  const games=positions.map(({n,black,white,moves})=>{
    const g=restorePosition({n,board:Array(n*n).fill(0),turn:1,history:[],captures:[0,0,0],passes:0,ended:false});
    for(const p of black)g.board[p]=1;
    for(const p of white)g.board[p]=2;
    for(const p of moves)if(g.play(p))throw Error("invalid fixture");
    return g;
  });
  const rows=await evaluate(session,games,positions[0].komi);
  const results=rows.map(({policy,win,loss,lead,ownership},i)=>{
    const g=games[i], white=g.turn===2;
    const legal=Array.from(policy,(v,p)=>p===g.board.length||!restorePosition(g).play(p)?v:-Infinity);
    const max=Math.max(...legal),sum=legal.reduce((s,x)=>s+Math.exp(x-max),0);
    return {win:white?win:loss,loss:white?loss:win,lead:white?lead:-lead,ownership:Array.from(ownership,x=>-x),policy:legal.map(x=>Number.isFinite(x)?Math.exp(x-max)/sum:null)};
  });
  self.postMessage({results,backend});
 }catch(e){self.postMessage({error:String(e)})}
};`;

test(
  "KataGo native V7 parity for browser ONNX, all models",
  { timeout: 180000 },
  async (t) => {
    const server = await createServer({
      base: "/yi/",
      server: { host: "127.0.0.1", port: 0 },
      plugins: [
        {
          name: "native-probe",
          enforce: "pre",
          transform(code, id) {
            if (id.split("?")[0].endsWith("/src/bot.worker.ts"))
              return code + "\n" + probe;
          },
        },
      ],
    });
    await server.listen();
    t.after(() => server.close());
    const gpu = !!process.env.TEST_WEBKIT;
    const browser = await (gpu ? webkit : chromium).launch(
      gpu ? {} : { args: ["--disable-webgpu"] },
    );
    t.after(() => browser.close());
    const p = await browser.newPage();
    p.on("pageerror", console.error);
    p.on("console", (msg) => {
      if (msg.type() === "error") console.error(msg.text().slice(0, 380));
    });
    const base =
      "http://127.0.0.1:" + server.httpServer.address().port + "/yi/";
    await p.goto(base + "ai/KataGo-LICENSE.txt");
    const actual = await p.evaluate(
      async ({ base, cases, models }) => {
        const w = new Worker(base + "src/bot.worker.ts", { type: "module" });
        const output = {};
        try {
          for (const model of models) {
            const rows = [];
            for (let i = 0; i < cases.length; ) {
              const positions = [cases[i++]];
              while (
                i < cases.length &&
                positions.length < 4 &&
                cases[i].n === positions[0].n &&
                cases[i].komi === positions[0].komi
              )
                positions.push(cases[i++]);
              const { results, backend } = await new Promise(
                (resolve, reject) => {
                  w.onerror = (e) =>
                    reject(Error(e.message || "worker startup"));
                  w.onmessage = ({ data }) =>
                    data.error ? reject(Error(data.error)) : resolve(data);
                  w.postMessage({ model, positions, base });
                },
              );
              for (const row of results) rows.push({ ...row, backend });
            }
            output[model] = rows;
          }
          return output;
        } finally {
          w.terminate();
        }
      },
      { base, cases: reference.cases, models: Object.keys(reference.outputs) },
    );
    const max = { policy: 0, ownership: 0, win: 0, loss: 0, lead: 0 };
    for (const [model, rows] of Object.entries(actual)) {
      assert.equal(rows.length, reference.cases.length);
      for (const [i, got] of rows.entries()) {
        assert.equal(got.backend, gpu ? "WebGPU" : "WASM");
        const expected = reference.outputs[model][i];
        for (const key of Object.keys(max)) {
          const a = [].concat(got[key]),
            b = [].concat(expected[key]);
          assert.equal(a.length, b.length);
          a.forEach((value, j) => {
            if (value === null || b[j] === null)
              return assert.equal(value, b[j]);
            const diff = Math.abs(value - b[j]);
            if (diff > max[key]) max[key] = diff;
            assert.ok(
              diff < (key === "lead" ? 0.002 : 0.0001),
              model +
                " " +
                reference.cases[i].id +
                " " +
                key +
                "[" +
                j +
                "] " +
                value +
                " vs " +
                b[j],
            );
          });
        }
      }
      console.log(
        model,
        rows[0].backend,
        rows.length,
        "cumulative maxima",
        max,
      );
    }
  },
);
