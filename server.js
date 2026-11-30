const express = require("express");
const { chromium } = require("playwright-core");

const app = express();
app.use(express.json({ limit: "32kb" }));
app.use(express.static("public"));

const PORT = process.env.PORT || 8080;
const TEST_KEY = process.env.TEST_KEY || "";

function authorized(req, res, next) {
  if (!TEST_KEY) return next();
  const supplied = req.get("x-test-key") || req.query.key || "";
  if (supplied !== TEST_KEY) return res.status(401).json({ ok: false, error: "Unauthorized: set TEST_KEY in service variables and send it as x-test-key." });
  next();
}

function validTelemostUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "telemost.yandex.ru" || url.hostname.endsWith(".telemost.yandex.ru"));
  } catch {
    return false;
  }
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "telemost-northflank-test" }));

app.post("/api/check", authorized, async (req, res) => {
  const target = String(req.body?.url || "");
  if (!validTelemostUrl(target)) {
    return res.status(400).json({ ok: false, error: "Enter an HTTPS URL from telemost.yandex.ru." });
  }

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu"
      ]
    });

    const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
    const response = await page.goto(target, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(5000);

    const result = {
      ok: true,
      httpStatus: response ? response.status() : null,
      finalUrl: page.url(),
      title: await page.title(),
      pageLoaded: true,
      checkedAt: new Date().toISOString(),
      note: "This only confirms that Chromium opened the page. It does not sign in, join a meeting, or send audio."
    };
    await browser.close();
    res.json(result);
  } catch (error) {
    if (browser) await browser.close().catch(() => {});
    res.status(500).json({
      ok: false,
      error: error.message || String(error),
      note: "The hosted Chromium browser could not open the page. Check the service logs and outbound network access."
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`[telemost-test] listening on ${PORT}`);
});
