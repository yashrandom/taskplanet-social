import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { connect } from "../src/db.js";
import { createApp } from "../src/app.js";
import { today } from "../src/common.js";

let store, server, base, alice, bob, id;
const data = (name) => ({
  name,
  username: name.toLowerCase(),
  email: name + "@example.com",
  password: "Local-test-1234",
});
async function request(path, { token, body, method = body ? "POST" : "GET", status = 200 } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: body && JSON.stringify(body),
  });
  const result = await response.json();
  assert.equal(response.status, status, path + " " + JSON.stringify(result).slice(0, 180));
  return result;
}
before(async () => {
  // Only create and clean a new, randomly named test database.
  const url = new URL(process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/");
  assert.ok(["127.0.0.1", "localhost"].includes(url.hostname), "Tests require local MongoDB.");
  url.pathname = "/orbit_test_" + randomUUID();
  store = await connect(url.href);
  server = createApp(store, { origin: "https://orbit.example" }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port + "/api";
});
after(async () => {
  if (server) server.close();
  if (store) {
    await store.db.dropDatabase();
    await store.client.close();
  }
});
test("signup, duplicate account, credential checks and private fields", async () => {
  for (const name of ["Alice", "Bob"])
    await request("/auth/signup", { body: data(name), status: 201 });
  await request("/auth/signup", { body: data("Alice"), status: 409 });
  await request("/auth/login", { body: { ...data("Bob"), password: "wrong one" }, status: 401 });
  alice = (await request("/auth/login", { body: data("Alice") })).token;
  bob = (await request("/auth/login", { body: data("Bob") })).token;
  const { user } = await request("/me", { token: alice });
  assert.equal(user.username, "alice");
  assert.ok(!user.passwordHash && !user.email && !user.sessions);
  const row = await store.users.findOne({ username: "alice" });
  assert.ok(row.passwordHash && !row.password && row.passwordHash !== data("Alice").password);
  assert.notEqual(row.sessions[0].hash, alice);
});
test("reject anonymous writes, empty and invalid posts", async () => {
  await request("/posts", { body: { text: "Hi" }, status: 401 });
  for (const body of [
    {},
    { text: "   " },
    { image: "data:image/jpeg;base64,fake" },
    { text: "a".repeat(2001) },
  ])
    await request("/posts", { token: alice, body, status: 400 });
});
test("text, image, combined posts and one daily publishing reward", async () => {
  const image =
    "data:image/png;base64," +
    (
      await sharp({ create: { width: 15, height: 10, channels: 3, background: "red" } })
        .png()
        .toBuffer()
    ).toString("base64");
  const first = await request("/posts", {
    token: alice,
    body: { text: "Hello #friends" },
    status: 201,
  });
  id = first.post._id;
  assert.equal(first.earned, 100);
  for (const body of [{ image }, { text: "Also an image!", image, promoted: true }]) {
    const result = await request("/posts", { token: alice, body, status: 201 });
    assert.equal(result.earned, 0);
    assert.ok(result.post.hasImage && !result.post.image);
    const response = await fetch(base + "/posts/" + result.post._id + "/image");
    assert.equal(response.headers.get("content-type"), "image/webp");
    assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).width, 15);
  }
  assert.equal((await request("/posts")).posts.length, 3);
  assert.equal((await request("/posts?promoted=true")).posts.length, 1);
  assert.equal((await request("/posts?q=%23friends")).posts[0]._id, id);
});
test("two accounts see one like under concurrent writes, named comments and one reward", async () => {
  const path = "/posts/" + id;
  const like = () => request(path + "/like", { method: "PUT", token: bob });
  const comment = () => request(path + "/comments", { body: { text: "Nice work" }, token: bob });
  await Promise.all([like(), like(), like()]);
  await request(path + "/comments", { body: { text: " " }, token: bob, status: 400 });
  const results = await Promise.all([comment(), comment()]);
  assert.equal(
    results.reduce((n, r) => n + r.earned, 0),
    5,
  );
  const { post, likes, comments } = await request(path);
  assert.equal(post.likeCount, 1);
  assert.equal(post.commentCount, 2);
  assert.equal(likes[0].username, "bob");
  assert.equal(comments[0].username, "bob");
  assert.equal((await request(path + "/like", { method: "DELETE", token: bob })).post.likeCount, 0);
  assert.equal((await like()).earned, 0);
  assert.equal((await request(path + "/share", { body: {}, token: bob })).post.shareCount, 1);
  assert.equal((await request("/posts?sort=liked")).posts[0]._id, id);
  assert.equal((await request("/posts?sort=commented")).posts[0]._id, id);
  assert.equal((await request("/posts?sort=shared")).posts[0]._id, id);
});
test("follow filter, public stream and comments before likes", async () => {
  assert.equal((await request("/posts?sort=following", { token: bob })).posts.length, 0);
  await request("/follow/alice", { method: "PUT", token: bob, body: { follow: true } });
  const all = await request("/posts?sort=following", { token: bob });
  assert.equal(all.posts.length, 3);
  const path = "/posts/" + all.posts[0]._id;
  const abort = new AbortController();
  try {
    const stream = await fetch(base + "/events", { signal: abort.signal });
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
    await reader.read();
    await request(path + "/comments", { token: bob, body: { text: "Hello" } });
    assert.match((await reader.read()).value, /"commentCount":1/);
    assert.equal((await request(path + "/like", { method: "PUT", token: bob })).earned, 5);
  } finally {
    abort.abort();
  }
});
test("stable keyset pagination, search and exactly two application collections", async () => {
  for (let i = 0; i < 9; i++)
    await request("/posts", { token: bob, body: { text: "Post " + i }, status: 201 });
  for (const sort of ["all", "liked", "shared", "commented"]) {
    const page = await request("/posts?sort=" + sort);
    assert.equal(page.posts.length, 8);
    const next = await request("/posts?sort=" + sort + "&cursor=" + page.next);
    assert.equal(next.next, null);
    assert.equal(new Set([...page.posts, ...next.posts].map((p) => p._id)).size, 12);
  }
  await request("/posts?cursor=invalid", { status: 400 });
  assert.equal((await request("/posts?q=%40alice")).posts.length, 3);
  assert.deepEqual((await store.db.listCollections().toArray()).map((c) => c.name).sort(), [
    "posts",
    "users",
  ]);
});
test("reward cap, new day, and server-side logout", async () => {
  await store.users.updateOne(
    { username: "bob" },
    {
      $set: {
        "daily.completed": Array.from({ length: 15 }, (_, i) => String(i)),
        "daily.day": today(),
      },
    },
  );
  const target = (await request("/posts?author=alice")).posts[1]._id;
  const path = "/posts/" + target;
  await request(path + "/like", { token: bob, method: "PUT" });
  assert.equal(
    (await request(path + "/comments", { token: bob, body: { text: "Good one!" } })).earned,
    0,
  );
  await store.users.updateOne({ username: "bob" }, { $set: { "daily.day": "2020-01-01" } });
  assert.equal(
    (await request("/posts", { token: bob, body: { text: "New day" }, status: 201 })).earned,
    100,
  );
  await request("/auth/logout", { token: bob, method: "POST" });
  await request("/me", { token: bob, status: 401 });
});

test("service discovery, database health and frontend origin settings", async () => {
  const root = await fetch(new URL("/", base));
  assert.equal((await root.json()).health, "/api/health");
  assert.deepEqual(await request("/health"), { ok: true });
  const preflight = (origin) =>
    fetch(base + "/posts", {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
  const allowed = await preflight("https://orbit.example");
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("access-control-allow-origin"), "https://orbit.example");
  assert.match(allowed.headers.get("access-control-allow-headers"), /authorization/i);
  const unlisted = await preflight("https://unknown.example");
  assert.equal(unlisted.headers.get("access-control-allow-origin"), null);
});
