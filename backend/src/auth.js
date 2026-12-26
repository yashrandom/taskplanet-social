import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { rateLimit } from "express-rate-limit";
import { account, check, string } from "./common.js";

const derive = promisify(scrypt);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const hashPassword = (password, salt) =>
  derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
const lifetime = 7 * 24 * 60 * 60 * 1000;

function credentials(body) {
  const email = string(body?.email, 254, "email").toLowerCase();
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email address.");
  const password = body?.password;
  check(
    typeof password === "string" && password.trim().length >= 8 && password.length <= 128,
    "Use 8–128 characters for your password.",
  );
  return { email, password };
}
export function authRoutes(app, users) {
  const limit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Too many attempts. Try again in 15 minutes." },
  });
  app.post("/api/auth/signup", limit, async (req, res) => {
    const { email, password } = credentials(req.body);
    const name = string(req.body.name, 36, "display name");
    const username = string(req.body.username, 20, "username").toLowerCase();
    check(
      /^[a-z0-9_]{3,20}$/.test(username),
      "Use 3–20 letters, numbers or underscores for your username.",
    );
    const salt = randomBytes(16).toString("hex");
    const passwordHash = (await hashPassword(password, salt)).toString("hex");
    await users.insertOne({
      name,
      username,
      email,
      salt,
      passwordHash,
      createdAt: new Date(),
      points: 0,
      sessions: [],
      following: [],
    });
    res.status(201).json({ message: "Account created. Log in to continue." });
  });
  app.post("/api/auth/login", limit, async (req, res) => {
    const { email, password } = credentials(req.body);
    const user = await users.findOne({ email });
    const hash = await hashPassword(password, user?.salt || "no-account");
    check(
      user?.passwordHash && timingSafeEqual(hash, Buffer.from(user.passwordHash, "hex")),
      "Incorrect email or password.",
      401,
    );
    const token = randomBytes(32).toString("hex");
    const session = { hash: digest(token), expires: new Date(Date.now() + lifetime) };
    // Retain only digests and at most five devices. No sessions collection.
    await users.updateOne(
      { _id: user._id },
      { $push: { sessions: { $each: [session], $slice: -5 } } },
    );
    res.json({ token, user: account(user) });
  });
  app.use("/api", async (req, res, next) => {
    const header = req.get("authorization");
    if (header) {
      check(/^Bearer [a-f0-9]{64}$/.test(header), "Your session expired. Log in again.", 401);
      req.sessionHash = digest(header.slice(7));
      req.user = await users.findOne(
        { sessions: { $elemMatch: { hash: req.sessionHash, expires: { $gt: new Date() } } } },
        { projection: { passwordHash: 0, salt: 0, sessions: 0, email: 0 } },
      );
      check(req.user, "Your session expired. Log in again.", 401);
    }
    next();
  });
  app.get("/api/me", requireUser, (req, res) => res.json({ user: account(req.user) }));
  app.post("/api/auth/logout", requireUser, async (req, res) => {
    await users.updateOne({ _id: req.user._id }, { $pull: { sessions: { hash: req.sessionHash } } });
    res.json({ ok: true });
  });
}
export function requireUser(req, res, next) {
  check(req.user, "Please log in first.", 401);
  next();
}
