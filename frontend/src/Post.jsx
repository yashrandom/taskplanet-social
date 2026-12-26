import { useEffect, useState } from "react";
import {
  Heart,
  MessageSquareText,
  Share2,
  Ellipsis,
  Sparkles,
  Rocket,
  SendHorizontal,
  Check,
  Copy,
  Users,
  ExternalLink,
} from "lucide-react";
import { api, apiUrl, relativeTime } from "./api";
import { Avatar, Loader, Modal } from "./shared";

function Activity({ post, mode, user, requireLogin, update, notice, close }) {
  const [data, setData] = useState(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (mode !== "comments" && mode !== "likes") return;
    const controller = new AbortController();
    api("/posts/" + post._id, { signal: controller.signal })
      .then(setData)
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      });
    return () => controller.abort();
  }, [post._id, post.revision, mode, retry]);
  async function submit(e) {
    e.preventDefault();
    if (!requireLogin() || !text.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api("/posts/" + post._id + "/comments", {
        method: "POST",
        body: { text },
      });
      update(result);
      setText("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const url = new URL(location.origin + location.pathname);
  url.searchParams.set("post", post._id);
  async function copy() {
    if (!requireLogin() || busy) return;
    setBusy(true);
    try {
      await navigator.clipboard.writeText(url.toString());
      update(await api("/posts/" + post._id + "/share", { method: "POST" }));
      notice("Post link copied");
      close();
    } catch (err) {
      setError(
        err.name === "NotAllowedError" ? "Select the link and copy it manually." : err.message,
      );
    } finally {
      setBusy(false);
    }
  }
  const title = { comments: "Comments", likes: "Liked by", share: "Share post", image: "Post image" }[
    mode
  ];
  const items = mode === "likes" ? data?.likes : data?.comments;
  return (
    <Modal close={close} title={title} wide={mode === "image"}>
      {mode === "image" ? (
        <img
          className="full-image"
          alt={"Upload by @" + post.author.username}
          src={apiUrl + "/posts/" + post._id + "/image"}
        />
      ) : mode === "share" ? (
        <div className="share-panel">
          <input
            aria-label="Post link"
            readOnly
            value={url.toString()}
            onFocus={(e) => e.target.select()}
          />
          <button className="primary" onClick={copy} disabled={busy}>
            <Copy size={17} />
            Copy link
          </button>
        </div>
      ) : (
        <>
          <div className="thread">
            {!items && !error && <Loader />}
            {items?.length === 0 && (
              <p className="muted">
                {mode === "likes" ? "No likes yet." : "No comments yet. Start the conversation!"}
              </p>
            )}
            {items
              ?.slice()
              .reverse()
              .map((item) => (
                <div className="row reply" key={item._id || item.username}>
                  <Avatar person={item} size={36} />
                  <div className="grow">
                    <b>{item.name}</b> <small>@{item.username}</small>
                    {mode === "comments" && (
                      <>
                        <p>{item.text}</p>
                        <small>{relativeTime(item.createdAt)}</small>
                      </>
                    )}
                  </div>
                </div>
              ))}
          </div>
          {mode === "comments" && (
            <form className="row comment-form" onSubmit={submit}>
              <input
                maxLength={500}
                placeholder={user ? "Write a comment…" : "Log in to comment"}
                aria-label="Comment text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onFocus={() => {
                  if (!user) requireLogin();
                }}
              />
              <button
                className="primary"
                disabled={busy || (!text.trim() && !!user)}
                aria-label="Send comment"
              >
                {busy ? <Loader /> : <SendHorizontal size={20} />}
              </button>
            </form>
          )}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}{" "}
          {!data && mode !== "share" && (
            <button
              className="link"
              onClick={() => {
                setRetry(retry + 1);
                setError("");
              }}
            >
              Retry
            </button>
          )}
        </p>
      )}
    </Modal>
  );
}

export function Post({ post, user, update, requireLogin, select, follow, notice, search }) {
  const [mode, setMode] = useState(null);
  const [busy, setBusy] = useState(false);
  const author = post.author;
  const own = author.username === user?.username;
  const following = user?.following.includes(author.username);
  const liked = post.likedBy.includes(user?.username);
  const complete = user?.daily.completed.includes(post._id);
  const total = user?.daily.completed.length || 0;
  async function like() {
    if (!requireLogin() || busy) return;
    setBusy(true);
    try {
      update(await api("/posts/" + post._id + "/like", { method: liked ? "DELETE" : "PUT" }));
    } catch (err) {
      notice(err.message);
    } finally {
      setBusy(false);
    }
  }
  function ensureLogin() {
    if (!user) setMode(null);
    return requireLogin();
  }
  return (
    <article className="panel post">
      {post.promoted && (
        <div className="boosted row">
          <Rocket size={15} /> Boosted
        </div>
      )}
      <div className="row author">
        <button
          onClick={() => select(author.username)}
          aria-label={"View posts by " + author.username}
        >
          <Avatar person={author} />
        </button>
        <div className="grow">
          <div className="row name">
            <button onClick={() => select(author.username)}>{author.name}</button>
            {author.avatar && <span className="badge">✦ Gold</span>}
          </div>
          <span className="handle">@{author.username}</span>
          <time dateTime={post.createdAt} title={new Date(post.createdAt).toLocaleString()}>
            {relativeTime(post.createdAt)}
          </time>
        </div>
        {!own && (
          <button
            className="follow"
            aria-pressed={!!following}
            onClick={() => follow(author.username, !following)}
          >
            {following ? "Following" : "Follow"}
          </button>
        )}
        <button className="icon more" onClick={() => setMode("options")} aria-label="Post options">
          <Ellipsis size={22} />
        </button>
      </div>
      {post.text && (
        <p className="content">
          {post.text.split(/(#[\p{L}\d_]+)/u).map((part, i) =>
            /^#[\p{L}\d_]+$/u.test(part) ? (
              <button key={i} className="link" onClick={() => search(part)}>
                {part}
              </button>
            ) : (
              part
            ),
          )}
        </p>
      )}
      {post.hasImage && (
        <button className="attachment" aria-label="Expand image" onClick={() => setMode("image")}>
          <img
            loading="lazy"
            src={apiUrl + "/posts/" + post._id + "/image"}
            alt={"Post by @" + author.username}
          />
        </button>
      )}
      {!own && (
        <div className={"earn row" + (complete ? " success" : "")}>
          {complete ? <Check size={15} /> : <Sparkles size={15} fill="currentColor" />}
          <span className="grow">
            {complete
              ? "You earned +5 Pts"
              : total === 15
                ? "Daily goal complete"
                : liked
                  ? "Comment to earn +5 Pts"
                  : "Like + Comment to earn +5 Pts"}
          </span>
          {total}/15
        </div>
      )}
      <div className="row actions between">
        <div className="row like-group">
          <button
            className="row"
            aria-label={liked ? "Unlike post" : "Like post"}
            aria-pressed={liked}
            disabled={busy}
            onClick={like}
          >
            <Heart fill={liked ? "currentColor" : "none"} />
          </button>
          <button aria-label={"View " + post.likeCount + " likes"} onClick={() => setMode("likes")}>
            {post.likeCount}
          </button>
          {!own && !complete && total < 15 && <span className="bonus pink">+5</span>}
        </div>
        <button
          className="row"
          aria-label={"Comments (" + post.commentCount + ")"}
          onClick={() => setMode("comments")}
        >
          <MessageSquareText />
          {post.commentCount}
          {!own && !complete && total < 15 && <span className="bonus">+5</span>}
        </button>
        <button
          className="row"
          aria-label={"Share (" + post.shareCount + ")"}
          onClick={() => setMode("share")}
        >
          <Share2 />
          {post.shareCount}
        </button>
      </div>
      {mode === "options" ? (
        <Modal title="Post options" close={() => setMode(null)}>
          <button
            className="row option"
            onClick={() => {
              setMode(null);
              select(author.username);
            }}
          >
            <Users size={18} />
            More from @{author.username}
          </button>
          <button className="row option" onClick={() => setMode("likes")}>
            <Heart size={18} />
            View likes
          </button>
          <button className="row option" onClick={() => setMode("share")}>
            <ExternalLink size={18} />
            Share post
          </button>
        </Modal>
      ) : (
        mode && (
          <Activity
            post={post}
            mode={mode}
            user={user}
            update={update}
            requireLogin={ensureLogin}
            notice={notice}
            close={() => setMode(null)}
          />
        )
      )}
    </article>
  );
}
