import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { check, account, string } from "./common.js";
import { authRoutes, requireUser } from "./auth.js";
import { postRoutes } from "./posts.js";

export function createApp(store, { origin = "http://localhost:5173", trustProxy = 0 } = {}) {
  const { db, users } = store;
  const app = express();
  app.disable("x-powered-by");
  if (trustProxy) app.set("trust proxy", trustProxy);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  const origins = origin.split(",").map((s) => new URL(s.trim()).origin);
  app.use(cors({ origin: origins, maxAge: 600 }));
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/", (req, res) => {
    res.json({ service: "Orbit Social API", health: "/api/health", feed: "/api/posts" });
  });
  app.get("/api/health", async (req, res) => {
    await db.command({ ping: 1 });
    res.json({ ok: true });
  });
  const writes = rateLimit({
    windowMs: 60000,
    limit: 90,
    skip: (req) => req.method === "GET",
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Too many requests. Try again in a minute." },
  });
  app.use("/api", writes, express.json({ limit: "7mb" }));

  // One public stream per tab. Never broadcast private account or session fields.
  const clients = new Set();
  app.get("/api/events", (req, res) => {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    res.write("retry: 4000\n\n");
    clients.add(res);
    const timer = setInterval(() => res.write(": keep-alive\n\n"), 25000);
    res.on("close", () => {
      clearInterval(timer);
      clients.delete(res);
    });
  });
  function broadcast(type, post) {
    const message = `data: ${JSON.stringify({ type, post })}\n\n`;
    for (const client of clients) client.write(message);
  }
  authRoutes(app, users);
  postRoutes(app, store, broadcast);

  app.get("/api/leaderboard", async (req, res) => {
    const entries = await users
      .find({}, { projection: { _id: 0, name: 1, username: 1, avatar: 1, points: 1 } })
      .sort({ points: -1, username: 1 })
      .limit(10)
      .toArray();
    res.json({ entries });
  });
  app.put("/api/follow/:username", requireUser, async (req, res) => {
    const username = string(req.params.username, 20, "username").toLowerCase();
    check(username !== req.user.username, "You cannot follow yourself.");
    check(typeof req.body?.follow === "boolean", "Specify whether to follow this user.");
    check(await users.findOne({ username }, { projection: { _id: 1 } }), "User not found.", 404);
    const change = req.body.follow
      ? { $addToSet: { following: username } }
      : { $pull: { following: username } };
    const user = await users.findOneAndUpdate({ _id: req.user._id }, change, {
      returnDocument: "after",
    });
    res.json({ user: account(user) });
  });
  app.use((req, res) => res.status(404).json({ message: "Page not found." }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === 11000)
      return res.status(409).json({ message: "That email or username is already taken." });
    if (error.type === "entity.too.large")
      return res.status(413).json({ message: "Choose a smaller image (5 MB maximum)." });
    if (error.type === "entity.parse.failed")
      return res.status(400).json({ message: "Invalid JSON." });
    if (error.status >= 400 && error.status < 500)
      return res.status(error.status).json({ message: error.message });
    console.error(error.name, error.code || "request failed");
    res.status(500).json({ message: "Something went wrong. Please try again." });
  });
  return app;
}
