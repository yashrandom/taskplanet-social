import { ObjectId } from "mongodb";
import { check, string, profile, processImage, today, postId } from "./common.js";
import { requireUser } from "./auth.js";
import { reward } from "./rewards.js";

const fields = new Map([
  ["all", "createdAt"],
  ["following", "createdAt"],
  ["liked", "likeCount"],
  ["commented", "commentCount"],
  ["shared", "shareCount"],
]);
export function createPost(author, text, image, promoted = false, createdAt = new Date()) {
  return {
    _id: new ObjectId(),
    author: profile(author),
    text,
    image,
    hasImage: !!image,
    promoted,
    createdAt,
    likes: [],
    comments: [],
    likeCount: 0,
    commentCount: 0,
    shareCount: 0,
    revision: 0,
  };
}

function summary(post) {
  // Images and comment threads are loaded separately, only when requested.
  const { image, comments, likes, ...rest } = post;
  return { ...rest, likedBy: likes.map((l) => l.username) };
}
function makeCursor(post, field) {
  const score = field === "createdAt" ? post.createdAt.getTime() : post[field];
  return `${field}.${score}.${post._id}`;
}
function afterCursor(value, field) {
  check(
    typeof value === "string" && /^[a-zA-Z]+\.\d{1,15}\.[a-f0-9]{24}$/.test(value),
    "Invalid page cursor.",
  );
  const [key, raw, id] = value.split(".");
  check(field === key, "Cursor does not match this order.");
  const score = key === "createdAt" ? new Date(Number(raw)) : Number(raw);
  // _id breaks ties so equal timestamps or counts never lose a page.
  return { $or: [{ [field]: { $lt: score } }, { [field]: score, _id: { $lt: postId(id) } }] };
}
export function postRoutes(app, { users, posts }, broadcast) {
  app.get("/api/posts", async (req, res) => {
    const { sort = "all", cursor, q, author, promoted } = req.query;
    const field = fields.get(sort);
    check(field, "Unknown feed order.");
    const filters = [{}];
    if (cursor) filters.push(afterCursor(cursor, field));
    if (sort === "following") filters.push({ "author.username": { $in: req.user?.following || [] } });
    if (author) filters.push({ "author.username": string(author, 20, "username").toLowerCase() });
    if (promoted === "true") filters.push({ promoted: true });
    if (q) {
      const term = string(q, 60, "search term")
        .replace(/^@/, "")
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filters.push({
        $or: ["text", "author.name", "author.username"].map((k) => ({
          [k]: { $regex: term, $options: "i" },
        })),
      });
    }
    const size = 8;
    const page = await posts
      .find({ $and: filters }, { projection: { image: 0, comments: 0 } })
      .sort({ [field]: -1, _id: -1 })
      .limit(size + 1)
      .toArray();
    const more = page.length > size;
    if (more) page.pop();
    res.json({ posts: page.map(summary), next: more ? makeCursor(page.at(-1), field) : null });
  });
  app.get("/api/posts/:id/image", async (req, res) => {
    const post = await posts.findOne({ _id: postId(req.params.id) }, { projection: { image: 1 } });
    check(post?.image, "Image not found.", 404);
    res
      .type("image/webp")
      .set("Cache-Control", "public, max-age=86400")
      .send(Buffer.from(post.image.value()));
  });
  app.get("/api/posts/:id", async (req, res) => {
    const post = await posts.findOne({ _id: postId(req.params.id) }, { projection: { image: 0 } });
    check(post, "Post not found.", 404);
    res.json({ post: summary(post), comments: post.comments, likes: post.likes });
  });
  app.post("/api/posts", requireUser, async (req, res) => {
    const text = string(req.body?.text, 2000, "post", true);
    const image = await processImage(req.body?.image);
    check(text || image, "Add some text or an image first.");
    const post = createPost(req.user, text, image, req.body?.promoted === true);
    await posts.insertOne(post);
    const result = await reward(users, req.user, post, "publish");
    const item = summary(post);
    broadcast("created", item);
    res.status(201).json({ post: item, ...result });
  });
  // Conditional writes keep embedded arrays and the indexed counters in sync.
  const mutate = (action) => async (req, res) => {
    const _id = postId(req.params.id);
    const by = profile(req.user);
    const entry = { ...by, day: today(), createdAt: new Date() };
    const filter = { _id };
    let change;
    if (action === "like") {
      filter["likes.username"] = { $ne: by.username };
      filter.likeCount = { $lt: 10000 };
      change = { $push: { likes: entry }, $inc: { likeCount: 1 } };
    } else if (action === "unlike") {
      filter["likes.username"] = by.username;
      change = { $pull: { likes: { username: by.username } }, $inc: { likeCount: -1 } };
    } else if (action === "comment") {
      const text = string(req.body?.text, 500, "comment");
      filter.commentCount = { $lt: 1000 };
      change = {
        $push: { comments: { ...entry, _id: new ObjectId(), text } },
        $inc: { commentCount: 1 },
      };
    } else change = { $inc: { shareCount: 1 } };
    change.$inc.revision = 1;
    let post = await posts.findOneAndUpdate(filter, change, {
      returnDocument: "after",
      projection: { image: 0 },
    });
    if (!post) {
      post = await posts.findOne({ _id }, { projection: { image: 0 } });
      check(post, "Post not found.", 404);
      check(action !== "comment", "This conversation is full.", 409);
      check(
        action !== "like" || post.likes.some((l) => l.username === by.username),
        "This post reached its like limit.",
        409,
      );
    }
    const result =
      action === "like" || action === "comment" ? await reward(users, req.user, post, action) : {};
    const item = summary(post);
    broadcast("changed", item);
    res.json({ post: item, ...result });
  };
  app.put("/api/posts/:id/like", requireUser, mutate("like"));
  app.delete("/api/posts/:id/like", requireUser, mutate("unlike"));
  app.post("/api/posts/:id/comments", requireUser, mutate("comment"));
  app.post("/api/posts/:id/share", requireUser, mutate("share"));
}
