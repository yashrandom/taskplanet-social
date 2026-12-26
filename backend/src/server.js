import "dotenv/config";
import { connect } from "./db.js";
import { createApp } from "./app.js";
import { seed } from "./seed.js";

try {
  const store = await connect(process.env.MONGODB_URI);
  if (process.env.SEED_DEMO === "true") await seed(store);
  const port = Number(process.env.PORT || 5000);
  const app = createApp(store, {
    origin: process.env.CLIENT_ORIGIN,
    trustProxy: Number(process.env.TRUST_PROXY || 0),
  });
  const server = app.listen(port, "0.0.0.0", () => console.log(`Social API running on port ${port}`));
  async function stop() {
    server.close();
    server.closeAllConnections();
    await store.client.close();
    process.exit(0);
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
} catch (err) {
  console.error(
    "Could not start the API.",
    err.name,
    err.code || "Check the MongoDB URI, database name, IP access list and client origin.",
  );
  process.exit(1);
}
