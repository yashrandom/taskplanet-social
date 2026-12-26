import { account, today } from "./common.js";

// A conditional update makes duplicate requests safe even from two tabs.
export async function reward(users, user, post, action) {
  const day = today();
  const key = post._id.toString();
  const username = user.username;
  const first = action === "publish";
  const eligible =
    first ||
    (post.author.username !== username &&
      post.likes.some((l) => l.username === username && l.day === day) &&
      post.comments.some((c) => c.username === username && c.day === day));
  const filter = { _id: user._id };
  if (eligible) {
    await users.updateOne(
      { ...filter, $or: [{ daily: { $exists: false } }, { "daily.day": { $lt: day } }] },
      { $set: { daily: { day, posted: false, completed: [] } } },
    );
    const unique = first
      ? { "daily.posted": false }
      : { "daily.completed": { $ne: key }, "daily.completed.14": { $exists: false } };
    const award = first
      ? { $set: { "daily.posted": true }, $inc: { points: 100 } }
      : { $push: { "daily.completed": key }, $inc: { points: 5 } };
    const result = await users.findOneAndUpdate({ ...filter, "daily.day": day, ...unique }, award, {
      returnDocument: "after",
    });
    if (result) return { user: account(result), earned: first ? 100 : 5 };
  }
  return { user: account(await users.findOne(filter)), earned: 0 };
}
