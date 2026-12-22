import { chromium } from "playwright-core"; import { createServer } from "vite";
const vite = await createServer({ configFile: "playground/vite.config.ts", logLevel: "error", server: { port: 0, open: false } }); await vite.listen();
const b = await chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist"] }); const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on("pageerror", (e) => console.log("ERR", e.message));
await p.goto(`http://localhost:${vite.httpServer.address().port}/`); await p.locator(".scenes li > button:first-child", { hasText: "Mudanza" }).click(); await p.waitForTimeout(1300);
const st = p.locator(".stage").first(); const box = await st.boundingBox(); await p.mouse.move(box.x + 500, box.y + 500);
for (let i = 0; i < 16; i++) { await p.screenshot({ path: `${process.argv[2]}/t${i}.png`, clip: box }); await p.waitForTimeout(230); }
console.log(await p.locator(".status dl").innerText().then((t) => t.replace(/\n/g, " "))); await b.close(); await vite.close(); process.exit();
