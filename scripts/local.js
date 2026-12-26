import { MongoMemoryServer } from "mongodb-memory-server-core";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { once } from "node:events";

const root = fileURLToPath(new URL("../", import.meta.url));
const testing = process.argv.includes("--test");
const windows = process.platform === "win32";
const children = [];
let mongo,
  stopping = false;
function ensurePackages(dir) {
  const cwd = path.join(root, dir);
  if (existsSync(path.join(cwd, "node_modules/.package-lock.json"))) return;
  const result = spawnSync(windows ? "npm.cmd" : "npm", ["ci", "--no-audit", "--no-fund"], {
    cwd,
    shell: windows,
    stdio: "inherit",
  });
  if (result.status !== 0) throw new Error("Dependency install failed in " + dir);
}
function run(dir, args, options = {}) {
  const child = spawn(process.execPath, args, {
    cwd: path.join(root, dir),
    env: { ...process.env, ...options },
    stdio: "inherit",
  });
  children.push(child);
  return child;
}
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  if (mongo) await mongo.stop();
  process.exit(code);
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
try {
  ensurePackages("backend");
  ensurePackages("frontend");
  const folder = path.join(root, ".local", "mongodb");
  if (!testing) mkdirSync(folder, { recursive: true });
  console.log("Starting local MongoDB. The first launch downloads the MongoDB binary.");
  mongo = await MongoMemoryServer.create({
    binary: { version: "7.0.24" },
    instance: {
      ...(!testing && { dbPath: folder }),
      storageEngine: "wiredTiger",
      ip: "127.0.0.1",
      args: [
        "--setParameter",
        "diagnosticDataCollectionEnabled=false",
        ...(!windows ? ["--nounixsocket"] : []),
      ],
    },
  });
  if (testing) {
    const test = run("backend", ["--test", "test/api.test.js"], {
      TEST_MONGODB_URI: mongo.getUri("orbit_tests"),
    });
    const [code] = await once(test, "exit");
    if (code !== 0) await stop(1);
    // Exercise the actual React components with a separate local API and test data.
    const { connect } = await import("../backend/src/db.js");
    const { createApp } = await import("../backend/src/app.js");
    const { seed } = await import("../backend/src/seed.js");
    const store = await connect(mongo.getUri("orbit_ui_test"));
    const server = createApp(store).listen(0, "127.0.0.1");
    await once(server, "listening");
    await seed(store);
    const ui = run("frontend", ["node_modules/vitest/vitest.mjs", "run"], {
      VITE_API_URL: "http://127.0.0.1:" + server.address().port,
    });
    const [result] = await once(ui, "exit");
    server.close();
    await store.client.close();
    await stop(result ?? 1);
  } else {
    const server = run("backend", ["src/server.js"], {
      MONGODB_URI: mongo.getUri("orbit_social"),
      CLIENT_ORIGIN: "http://localhost:5173,http://127.0.0.1:5173",
      PORT: "5000",
      TRUST_PROXY: "0",
      SEED_DEMO: "true",
    });
    server.on("exit", (code) => stop(code ?? 1));
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      ready = await fetch("http://127.0.0.1:5000/api/health")
        .then((r) => r.ok)
        .catch(() => false);
    }
    if (!ready) throw new Error("Local API did not start. Check port 5000.");
    const web = run(
      "frontend",
      [
        "node_modules/vite/bin/vite.js",
        "--host",
        "127.0.0.1",
        "--port",
        "5173",
        "--strictPort",
        ...(process.argv.includes("--open") ? ["--open"] : []),
      ],
      { VITE_API_URL: "http://127.0.0.1:5000" },
    );
    web.on("exit", (code) => stop(code ?? 1));
  }
} catch (err) {
  console.error(err.message);
  await stop(1);
}
