import { Heart, SquarePen, ChevronRight, Check, Sparkles, Trophy } from "lucide-react";
import { Avatar } from "./shared";

export function Rewards({ user, compose, browse }) {
  const posted = user?.daily.posted;
  const done = user?.daily.completed.length || 0;
  const left = (posted ? 0 : 100) + 75 - 5 * done;
  return (
    <section className="rewards panel" aria-label="Daily Social Rewards">
      <div className="reward-head row">
        <span className="medal">
          <Sparkles fill="currentColor" size={20} />
        </span>
        <div className="grow">
          <h2>Daily Social Rewards</h2>
          <p>Complete tasks to earn bonus points</p>
        </div>
        <strong>{left ? "+" + left + " Pts Left" : "All done!"}</strong>
      </div>
      <div className="reward-body">
        <button className="task publish" onClick={compose}>
          <span className="orb">{posted ? <Check /> : <SquarePen />}</span>
          <span className="grow">
            <b>Publish Your 1st Post</b>
            <small>
              {posted ? "You earned 100 points today!" : "Share a post today & get +100 Points!"}
            </small>
          </span>
          <strong>{posted ? "Done" : "+100 Pts"}</strong>
          <ChevronRight size={17} />
        </button>
        <button className="task engage" onClick={browse}>
          <span className="orb">
            <Heart fill="currentColor" />
          </span>
          <span className="grow">
            <b>Like &amp; Comment on Posts</b>
            <small>+5 Pts per post • Like &amp; comment on the same post</small>
          </span>
          <strong>{done} / 15</strong>
          <span className="progress">
            <i style={{ width: (done / 15) * 100 + "%" }} />
          </span>
        </button>
      </div>
    </section>
  );
}
export function Rankings({ entries, select, full = false }) {
  return (
    <section className={full ? "rank-list" : "panel rank-list desktop-only"}>
      {!full && (
        <h2 className="row">
          <Trophy size={19} color="#ffc74c" /> Leaderboard
        </h2>
      )}
      {!entries.length && <p className="muted">Earn points to get on the board.</p>}
      {entries.slice(0, full ? 10 : 4).map((person, i) => (
        <button className="row person" onClick={() => select(person.username)} key={person.username}>
          <strong className={"rank place" + i}>{i + 1}</strong>
          <Avatar person={person} size={34} />
          <span className="grow">
            <b>{person.name}</b>
            <small>@{person.username}</small>
          </span>
          <strong>
            {person.points} <span>pts</span>
          </strong>
        </button>
      ))}
    </section>
  );
}
