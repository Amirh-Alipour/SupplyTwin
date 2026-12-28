const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const root = path.resolve(__dirname, "..");
const server = http.createServer((req, res) => {
  const file = req.url.slice(1);
  if (!/^(data\/)?[a-zA-Z]+\.(js|html|css)$/.test(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  if (!fs.existsSync(path.join(root,file))) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader(
    "Content-Type",
    file.endsWith("html")
      ? "text/html; charset=utf-8"
      : file.endsWith("js")
        ? "text/javascript; charset=utf-8"
        : "text/css",
  );
  res.end(fs.readFileSync(path.join(root, file)));
});
async function run() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
  });
  try {
    const errors = [];
    for (const entry of ["index.html", "SupplyTwin.html"]) {
      const p = await browser.newPage({
        viewport: { width: 1360, height: 1090 },
        reducedMotion: "reduce",
      });
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(7500);
      const screenshot = async (name) => {
        if (process.env.SCREENSHOTS && entry === "SupplyTwin.html")
          await p.screenshot({
            path: path.join(root, "docs", name + ".png"),
            fullPage: true,
          });
      };
      const csv = async (id, count) => {
        const event = p.waitForEvent("download");
        await p.click("#" + id);
        const file = await (await event).path();
        const raw = fs.readFileSync(file, "utf8");
        assert.equal(raw.trim().split("\n").length, count + 1);
        return raw;
      };
      await p.goto("http://127.0.0.1:" + server.address().port + "/" + entry);
      assert.deepEqual(errors, []);
      await screenshot("scenario");
      assert.match(await p.innerText("#metrics"), /7,906/);
      await p.click("#play");
      await p.waitForFunction(
        () => document.querySelector("#daySlider").value === "2",
      );
      await p.click("#play");
      assert.match(await p.innerText("#phase"), /Normal/);
      await p.focus('[data-name="Turin"]');
      await p.keyboard.press("Enter");
      assert.equal(await p.inputValue("#site"), "Turin");
      await p.click('[data-case="3"]');
      assert.match(await p.innerText("#metrics"), /102/);
      await p.click("#reset");
      const daily = await csv("export", 84);
      if (process.env.SCREENSHOTS && entry === "SupplyTwin.html")
        fs.writeFileSync(
          path.join(root, "docs/default.csv"),
          daily.replaceAll("\r", "") + "\n",
        );
      await p.click("#sourceTitle");
      const template = await csv("template", 364);
      const upload = async (content) =>
        p.setInputFiles("#localFile", {
          name: "fixture.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(content),
        });
      await upload(template);
      await p.getByText(/Loaded both local/).waitFor();
      await upload("bad");
      await p.getByText(/Previous data retained/).waitFor();
      assert.match(await csv("export", 84), /Local/);
      await p.click("#restore");
      await p.click("#sourceTitle");
      await p.click("[data-page=joint]");
      await p.click("#stability");
      assert.match(await p.innerText("#stabilityText"), /5 of 5/);
      assert.equal(await p.locator("[data-cell]").count(), 45);
      await p.click('[data-period="3"]');
      assert.match(await p.innerText(".sharing"), /653.76/);
      await screenshot("allocation");
      const ledger = await csv("sharedLedger", 56);
      assert.equal(
        ledger.replaceAll("\r", "").trim(),
        fs.readFileSync(path.join(root, "docs/sharing.csv"), "utf8").trim(),
      );
      await csv("jointLedger", 56);
      await p.selectOption("#risk", "100");
      await p.selectOption("#delay", "8");
      await p.selectOption("#budget", "0");
      assert.equal(await p.locator("[data-cell]").count(), 1);
      await p.selectOption("#budget", "800");
      assert.equal(await p.locator("[data-cell]").count(), 153);
      await p.selectOption("#planList", "0");
      assert.match(await p.innerText("#inspect"), /Jumbo 0/);
      await csv("allPlans", 1530);
      await p.click("#reset");
      await p.click("[data-page=validation]");
      await p.selectOption("#family", "Lunch Bag");
      await p.click('[data-fold="2"]');
      await screenshot("backtest");
      assert.match(await p.innerText("#validation"), /Last week leads/);
      await csv("foldcsv", 40);
      for (const width of [1024, 820, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        await p.click("#reset");
        for (const tab of [
          "lab",
          "joint",
          "validation",
          "policies",
          "methods",
        ]) {
          await p.click("[data-page=" + tab + "]");
          if (process.env.SCREENSHOTS && width === 390 && tab === "lab")
            await screenshot("mobile");
          const actual = await p.evaluate(
            () => document.documentElement.scrollWidth,
          );
          if (actual > width) errors.push([tab, width, actual]);
        }
      }
      await p.close();
      console.log(entry, "checked", errors);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
