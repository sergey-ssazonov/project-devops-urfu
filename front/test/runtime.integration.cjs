const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const loaded = new Map();
function load(relative) {
  const filename = path.resolve(__dirname, "..", relative);
  if (loaded.has(filename)) return loaded.get(filename);
  const result = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = mod.require.bind(mod);
  mod.require = (specifier) => {
    if (specifier.startsWith(".")) {
      const dependency = path.resolve(
        path.dirname(filename),
        specifier + ".ts",
      );
      if (fs.existsSync(dependency)) return load(dependency);
    }
    return originalRequire(specifier);
  };
  mod._compile(result.outputText, filename);
  loaded.set(filename, mod.exports);
  return mod.exports;
}
test("API proxy, server transport and browser URL are configured at runtime", async () => {
  const seen = [];
  const server = http.createServer((request, response) => {
    seen.push({ url: request.url, headers: request.headers });
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ backend: request.url }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const proxy = load("app/api/[...path]/route.ts");
    process.env.API_ORIGIN = origin;
    assert.equal((await load("app/ready/route.ts").GET()).status, 200);
    seen.length = 0;
    const response = await proxy.GET(
      {
        nextUrl: new URL("http://site/api/words?search=test"),
        headers: { cookie: "private", "x-api-key": "private" },
      },
      { params: { path: ["words"] } },
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).backend, "/api/words?search=test");
    assert.equal(seen[0].headers.cookie, undefined);
    assert.equal(seen[0].headers["x-api-key"], undefined);
    const axios = load("src/shared/lib/axios.ts").default;
    assert.equal((await axios.get("/tales")).data.backend, "/api/tales");
    process.env.API_ORIGIN = "http://127.0.0.1:1";
    assert.equal(
      (
        await proxy.GET(
          { nextUrl: new URL("http://site/api/words") },
          { params: { path: ["words"] } },
        )
      ).status,
      502,
    );
    assert.equal(
      (
        await proxy.GET(
          { nextUrl: new URL("http://site/api/docs") },
          { params: { path: ["docs"] } },
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await proxy.GET(
          { nextUrl: new URL("http://site/api/words") },
          { params: { path: ["words", "..", "docs"] } },
        )
      ).status,
      400,
    );
    global.window = {};
    const browser = await axios.get("/words", {
      adapter: async (config) => ({
        data: config.baseURL,
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      }),
    });
    assert.equal(browser.data, "/api");
  } finally {
    delete global.window;
    delete process.env.API_ORIGIN;
    await new Promise((resolve) => server.close(resolve));
  }
});
test("sitemap and robots read deploy origin after build", async () => {
  const sitemap = load("app/sitemap.xml/route.ts");
  const robots = load("app/robots.txt/route.ts");
  try {
    for (const origin of ["https://first.example", "https://second.example"]) {
      process.env.SITE_ORIGIN = origin;
      assert.ok((await sitemap.GET().text()).includes(origin + "/about"));
      assert.ok((await robots.GET().text()).includes(origin + "/sitemap.xml"));
    }
  } finally {
    delete process.env.SITE_ORIGIN;
  }
});

test("API_ORIGIN is mandatory and validated across server requests, proxy and readiness", async () => {
  const previousOrigin = process.env.API_ORIGIN;
  const { getApiOrigin } = load("src/shared/lib/api-origin.ts");
  const axios = load("src/shared/lib/axios.ts").default;
  const proxy = load("app/api/[...path]/route.ts");
  const ready = load("app/ready/route.ts");
  const originalFetch = global.fetch;
  let fetches = 0;
  global.fetch = async () => {
    fetches++;
    throw new Error("Unexpected fetch");
  };
  try {
    for (const value of [
      undefined,
      "",
      "  ",
      "invalid",
      "ftp://api",
      "https://user:secret@api",
      "https://api/path",
      "https://api?token=secret",
      "https://api#fragment",
    ]) {
      if (value === undefined) delete process.env.API_ORIGIN;
      else process.env.API_ORIGIN = value;
      const message = !value?.trim()
        ? /API_ORIGIN is required/
        : /API_ORIGIN must be/;
      assert.throws(getApiOrigin, message);
      await assert.rejects(axios.get("/words"), message);
      assert.equal(
        (
          await proxy.GET(
            { nextUrl: new URL("http://site/api/words") },
            { params: { path: ["words"] } },
          )
        ).status,
        502,
      );
      assert.equal((await ready.GET()).status, 503);
    }
    assert.equal(fetches, 0);
    for (const origin of ["http://api:3001", "https://api.example/"]) {
      process.env.API_ORIGIN = origin;
      assert.equal(getApiOrigin(), new URL(origin).origin);
    }
  } finally {
    global.fetch = originalFetch;
    if (previousOrigin === undefined) delete process.env.API_ORIGIN;
    else process.env.API_ORIGIN = previousOrigin;
  }
});
