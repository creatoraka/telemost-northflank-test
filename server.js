
const express = require("express");
const path = require("path");
const { chromium } = require("playwright-core");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Проверка работы сервера
app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "telemost-northflank-test"
  });
});

// Проверка ссылки на Телемост через Chromium
app.post("/api/check", async (req, res) => {
  const { url } = req.body || {};

  if (!url) {
    return res.status(400).json({
      ok: false,
      error: "Не указана ссылка"
    });
  }

  let parsedUrl;

  try {
    parsedUrl = new URL(url);
  } catch {
    return res.status(400).json({
      ok: false,
      error: "Некорректная ссылка"
    });
  }

  if (parsedUrl.hostname !== "telemost.yandex.ru") {
    return res.status(400).json({
      ok: false,
      error: "Разрешены только ссылки Яндекс Телемоста"
    });
  }

  let browser;

  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage"
      ]
    });

    const page = await browser.newPage();

    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 30000
    });

    const result = {
      ok: true,
      status: response ? response.status() : null,
      title: await page.title(),
      url: page.url()
    };

    return res.json(result);

  } catch (error) {
    console.error("[CHECK ERROR]", error);

    return res.status(500).json({
      ok: false,
      error: error.message
    });

  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server started on port ${PORT}`);
});
