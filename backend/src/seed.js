import "dotenv/config";
import { pathToFileURL } from "node:url";
import { connect } from "./db.js";
import { profile } from "./common.js";
import { createPost } from "./posts.js";
import sharp from "sharp";

const people = [
  ["Sia Kapoor", "siablooms", "🌹", 350],
  ["Arjun Das", "arjun", "🏔️", 275],
  ["Meera Nair", "meera", "🌻", 210],
  ["Kabir Rao", "kabir", "🚀", 195],
  ["Isha Jain", "isha", "🦋", 140],
  ["Sam Roy", "samroy", "🪐", 120],
  ["Noor Ali", "noor", "🌸", 85],
  ["Aarav Shah", "aarav", "🎧", 65],
].map(([name, username, avatar, points]) => ({
  name,
  username,
  avatar,
  points,
  email: username + "@example.invalid",
  sessions: [],
  following: [],
  demo: true,
  createdAt: new Date(),
}));

const posts = [
  [0, "Happy holidays, everyone! 🎄 🎁", 4, 2, 0, true],
  [1, "Good afternoon everyone ☀️", 1, 1, 0],
  [
    2,
    "What’s one thing you learned this week? I finally got my first React app online. 🚀 #BuildInPublic",
    3,
    3,
    1,
  ],
  [3, "Hello 👋 Happy to be here!", 2, 1, 3],
  [
    4,
    "I’m starting a 7-day photo challenge. Share a little detail from your day. 📷 #PhotoChallenge",
    3,
    1,
    1,
    true,
  ],
  [5, "Good morning everyone 🌻", 5, 2, 0],
  [
    0,
    "🏆 LEADERBOARD ACHIEVEMENT 🏆\n🎯 I earned a spot on the leaderboard!\n\n💪 Join the competition!\n#Social #Leaderboard #Winning",
    7,
    5,
    0,
  ],
  [6, "Today’s tiny win was getting up in time for the sunrise. 🌄", 2, 0, 1],
  [7, "What’s on your coding playlist today? 🎧", 4, 3, 2],
  [5, "Weekend plans? A long walk, a good book and no alarms. 📚", 0, 0, 0],
  [2, "Share your favourite keyboard shortcut. Mine is Ctrl + Shift + T.", 1, 2, 1],
  [1, "First post here! Excited to meet the community. ✨", 1, 1, 0],
];
// An optional example of an image attachment. It contains no scraped profiles.
async function awardImage() {
  const card = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="630">
 <defs><linearGradient id="g"><stop stop-color="#fb6470"/><stop offset="1" stop-color="#ff9856"/></linearGradient></defs>
 <rect width="800" height="630" fill="#fff"/><rect width="800" height="155" fill="url(#g)"/>
 <g font-family="sans-serif" text-anchor="middle" font-weight="bold">
 <text x="400" y="72" font-size="44" fill="white">CONGRATULATIONS!</text>
 <text x="400" y="122" font-size="30" font-weight="normal" fill="white">My Leaderboard Achievement</text>
 <circle cx="400" cy="225" r="49" fill="#ffe8eb"/><text x="400" y="240" fill="#cc3160" font-size="40">SK</text>
 <text x="400" y="319" font-size="36">Sia Kapoor</text><text x="400" y="359" fill="#515570" font-weight="normal" font-size="25">@siablooms</text>
 ${[29, 20].map((rank, i) => `<g transform="translate(${180 + i * 235},393)" fill="white"><rect width="205" height="199" rx="26" fill="#159f90"/><text x="103" y="48" font-size="24">QUIZ</text><text x="103" y="117" font-size="60">#${rank}</text><text x="103" y="166" font-size="22">${i ? "WEEKLY" : "DAILY"}</text></g>`).join("")}
 </g></svg>`;
  return sharp(Buffer.from(card)).webp().toBuffer();
}
export async function seed(store) {
  if (
    (await store.posts.findOne({}, { projection: { _id: 1 } })) ||
    (await store.users.findOne({ demo: { $ne: true } }))
  )
    return;
  const image = await awardImage();
  // These fictional users have no password hash and cannot sign in.
  for (const user of people)
    await store.users.updateOne(
      { username: user.username },
      { $setOnInsert: user },
      { upsert: true },
    );
  const rows = posts.map(([id, text, n, c, shares, promoted], i) => {
    const time = Date.now() - (i === 0 ? 5 : i * 29) * 60000;
    const item = createPost(people[id], text, i === 6 ? image : null, !!promoted, new Date(time));
    const others = people.filter((_, index) => index !== id);
    const entry = (u, j) => ({
      ...profile(u),
      createdAt: new Date(time + (j + 1) * 12000),
      day: "demo",
    });
    item.likes = others.slice(0, n).map(entry);
    item.likeCount = n;
    const replies = [
      ["Happy holidays to you too! 🎄", "Have a wonderful week!"],
      ["Good afternoon! 🌞"],
      ["I learned CSS Grid.", "Congrats on shipping it!", "I tried building a REST API."],
      ["Welcome!"],
      ["Count me in!"],
      ["Morning!", "Have a great day!"],
      [
        "Well done!",
        "Nice work!",
        "Congratulations! 🏆",
        "That’s a great score!",
        "See you in the next quiz!",
      ],
      [],
      ["Lo-fi beats 🎵", "Mostly instrumental jazz.", "I prefer silence!"],
      [],
      ["Ctrl + K", "I use Ctrl + P a lot."],
      ["Welcome!"],
    ];
    item.comments = others
      .slice(0, c)
      .map((u, j) => ({ ...entry(u, j), _id: `demo-${i}-${j}`, text: replies[i][j] }));
    item.commentCount = c;
    item.shareCount = shares;
    return item;
  });
  await store.posts.insertMany(rows);
  console.log("Added fictional sample accounts and posts.");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const store = await connect(process.env.MONGODB_URI);
  try {
    await seed(store);
  } finally {
    await store.client.close();
  }
}
