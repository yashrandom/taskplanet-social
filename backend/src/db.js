import { MongoClient } from "mongodb";

export async function connect(uri) {
  if (!uri) throw new Error("Set MONGODB_URI in backend/.env");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000, maxPoolSize: 12 });
  try {
    await client.connect();
    const db = client.db();
    if (["test", "admin", "local", "config"].includes(db.databaseName))
      throw new Error("Include a dedicated database name, e.g. /orbit_social, in MONGODB_URI");
    const users = db.collection("users"),
      posts = db.collection("posts");
    await users.createIndexes([
      { key: { email: 1 }, unique: true },
      { key: { username: 1 }, unique: true },
      { key: { "sessions.hash": 1 }, sparse: true },
      { key: { points: -1, username: 1 } },
    ]);
    await posts.createIndexes([
      { key: { createdAt: -1, _id: -1 } },
      { key: { "author.username": 1, createdAt: -1, _id: -1 } },
      { key: { promoted: 1, createdAt: -1, _id: -1 } },
      ...["likeCount", "commentCount", "shareCount"].map((key) => ({ key: { [key]: -1, _id: -1 } })),
    ]);
    return { db, client, users, posts };
  } catch (err) {
    await client.close();
    throw err;
  }
}
