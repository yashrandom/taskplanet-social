import { useState, useEffect, useRef, useCallback } from "react";
import {
  Moon,
  Sun,
  Search,
  Plus,
  House,
  ClipboardCheck,
  Globe2,
  Trophy,
  MessageCircleMore,
  LogOut,
  UserRound,
  ChevronRight,
  X,
  ArrowUp,
  SquarePen,
  Star,
} from "lucide-react";
import { api, getToken, saveToken } from "./api";
import { Auth, Avatar, Modal, Empty, Coin, Loader } from "./shared";
import { useFeed } from "./useFeed";
import { Post } from "./Post";
import Composer from "./Composer";
import { Rewards, Rankings } from "./Rewards";

const tabs = [
  ["all", "All Posts"],
  ["following", "For You"],
  ["liked", "Most Liked"],
  ["commented", "Most Commented"],
  ["shared", "Most Shared"],
];
const nav = [
  ["Home", House],
  ["Tasks", ClipboardCheck],
  ["Social", Globe2],
  ["Leaderboard", Trophy],
  ["Chat", MessageCircleMore],
];
function day() {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
}

export default function App() {
  const [user, setUser] = useState(null);
  const [draftKey, setDraftKey] = useState(0);
  const [theme, setTheme] = useState(() => localStorage.getItem("orbit-theme") || "dark");
  const [modal, setModal] = useState(null);
  const [message, setMessage] = useState("");
  const [sort, setSort] = useState("all");
  const [author, setAuthor] = useState("");
  const [promotions, setPromotions] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [ranks, setRanks] = useState([]);
  const [postId, setPostId] = useState(() => new URLSearchParams(location.search).get("post"));
  const textarea = useRef(null),
    feedEl = useRef(null),
    timer = useRef(null);
  const feed = useFeed({ sort, author, promotions, query, postId, user });
  const notice = useCallback((msg) => {
    setMessage(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 3200);
  }, []);
  const close = () => setModal(null);
  function requireLogin() {
    if (user) return true;
    setModal("login");
    return false;
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("orbit-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#090f1c" : "#f5f8ff";
  }, [theme]);

  useEffect(() => {
    const expire = () => {
      setDraftKey((n) => n + 1);
      setUser(null);
      setModal("login");
      notice("Session expired. Please log in again.");
    };
    window.addEventListener("orbit-expired", expire);
    const token = getToken();
    if (token)
      api("/me")
        .then((result) => {
          if (getToken() === token) setUser(result.user);
        })
        .catch((err) => notice(err.message));
    return () => window.removeEventListener("orbit-expired", expire);
  }, [notice]);
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      if (user.daily.day !== day())
        api("/me")
          .then((result) => setUser(result.user))
          .catch(() => {});
    }, 30000);
    return () => clearInterval(interval);
  }, [user]);
  useEffect(() => {
    const controller = new AbortController();
    api("/leaderboard", { signal: controller.signal })
      .then((result) => setRanks(result.entries))
      .catch(() => {});
    return () => controller.abort();
  }, [user?.username, user?.points, modal === "Leaderboard", feed.error]);

  function clearLink() {
    if (postId) {
      history.replaceState(null, "", location.pathname);
      setPostId(null);
    }
  }
  function reset() {
    clearLink();
    setAuthor("");
    setSort("all");
    setSearchInput("");
    setQuery("");
    setPromotions(false);
    close();
  }
  function browse() {
    close();
    requestAnimationFrame(() =>
      feedEl.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }
  function compose() {
    close();
    clearLink();
    requestAnimationFrame(() => {
      textarea.current?.focus({ preventScroll: true });
      textarea.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }
  function search(value) {
    reset();
    setSearchInput(value.trim());
    setQuery(value.trim());
    browse();
  }
  function select(handle) {
    reset();
    setAuthor(handle);
    browse();
  }
  function update({ post, user, earned }) {
    if (post) feed.patch(post);
    if (user) setUser(user);
    if (earned) notice("You earned +" + earned + " points!");
  }
  async function follow(handle, follow) {
    if (!requireLogin()) return;
    try {
      update(await api("/follow/" + handle, { method: "PUT", body: { follow } }));
      notice((follow ? "Following @" : "Unfollowed @") + handle);
    } catch (err) {
      notice(err.message);
    }
  }
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch (err) {
      notice(err.message);
    } finally {
      saveToken(null);
      setDraftKey((n) => n + 1);
      setUser(null);
      reset();
    }
  }
  function navigate(label) {
    if (label === "Home") {
      reset();
      feed.reload();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (label === "Social") {
      reset();
      browse();
    } else if (label === "Chat") {
      reset();
      setSort("commented");
      browse();
      notice("Join a conversation in the comments.");
    } else setModal(label);
  }
  const account = () => setModal(user ? "profile" : "login");
  const rewardProps = {
    user,
    compose,
    browse: () => {
      reset();
      browse();
    },
  };
  return (
    <>
      <header>
        <div className="shell topbar">
          <button className="brand row desktop-only" onClick={() => navigate("Home")}>
            <img width="40" height="40" alt="" src="/orbit.svg" />
            Orbit
          </button>
          <h1 className="mobile-title">Social</h1>
          <form
            className="row search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              search(searchInput);
            }}
          >
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              maxLength={60}
              aria-label="Search posts and users"
              placeholder="Search promotions, users, posts…"
            />
            <button className="icon" aria-label="Search">
              <Search />
            </button>
            <button
              type="button"
              className="mobile-profile"
              onClick={account}
              aria-label="View account"
            >
              <Avatar person={user} size={40} />
            </button>
          </form>
          <div className="row account-bar">
            <button onClick={() => setModal("Tasks")} title="Reward points" className="points row">
              {user?.points || 0} <Coin />
            </button>
            <button
              className="icon theme"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Switch theme"
            >
              {theme === "dark" ? <Moon /> : <Sun />}
            </button>
            {user ? (
              <button className="profile" onClick={account} aria-label="My profile">
                <Avatar person={user} size={36} />
              </button>
            ) : (
              <button className="primary compact" onClick={account}>
                Log in
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="shell layout">
        <aside className="left">
          <nav aria-label="Main navigation">
            {nav.map(([label, Icon]) => (
              <button
                key={label}
                onClick={() => navigate(label)}
                className={label === "Social" ? "active" : ""}
              >
                <Icon size={23} strokeWidth={1.8} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <button className="desktop-only primary new-post" onClick={compose}>
            <SquarePen size={18} />
            Create Post
          </button>
          <div className="desktop-only left-bottom">
            {user ? (
              <button className="row side-account" onClick={account}>
                <Avatar person={user} size={36} />
                <span className="grow">
                  <b>{user.name}</b>
                  <small>@{user.username}</small>
                </span>
                <ChevronRight size={18} />
              </button>
            ) : (
              <button className="link row" onClick={() => setModal("signup")}>
                <UserRound size={18} />
                Create account
              </button>
            )}
          </div>
        </aside>
        <main>
          <div className="desktop-only feed-heading">
            <h1>Social</h1>
          </div>
          <div className="mobile-rewards">
            <Rewards {...rewardProps} />
          </div>
          <Composer
            key={draftKey}
            user={user}
            textarea={textarea}
            requireLogin={requireLogin}
            promotions={promotions}
            setPromotions={(value) => {
              clearLink();
              setPromotions(value);
              setAuthor("");
              setQuery("");
              setSearchInput("");
              setSort("all");
            }}
            published={(result) => {
              update(result);
              reset();
              feed.reload();
              browse();
              notice(result.earned ? "Posted! +100 points earned" : "Post published");
            }}
          />
          <section className="feed" ref={feedEl} aria-label="Public posts">
            <div className="filters">
              {tabs.map(([id, title]) => (
                <button
                  key={id}
                  aria-pressed={sort === id && !postId}
                  onClick={(e) => {
                    clearLink();
                    setSort(id);
                    e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                  }}
                >
                  {title}
                </button>
              ))}
            </div>
            {(query || author || postId || promotions) && (
              <button className="row filter-chip" onClick={reset}>
                {postId
                  ? "Shared post"
                  : author
                    ? "@" + author
                    : query
                      ? "Results for “" + query + "”"
                      : "Promotions"}{" "}
                <X size={16} />
              </button>
            )}
            {feed.items.map((post) => (
              <Post
                key={post._id}
                {...{ post, user, update, requireLogin, select, follow, search, notice }}
              />
            ))}
            {feed.loading && (
              <div role="status" className="status row">
                <Loader />
                Loading posts…
              </div>
            )}
            {feed.error && (
              <div className="status">
                <p className="error">{feed.error}</p>
                <button className="link" onClick={feed.cursor ? feed.more : feed.reload}>
                  Try again
                </button>
              </div>
            )}
            {!feed.loading && !feed.error && feed.items.length === 0 && (
              <Empty
                title={
                  sort === "following"
                    ? "Your feed is waiting"
                    : query
                      ? "No matching posts"
                      : "No posts yet"
                }
              >
                {sort === "following" ? (
                  <>
                    <p>Follow people to see their posts here.</p>
                    <button className="link" onClick={reset}>
                      Explore all posts
                    </button>
                  </>
                ) : query || author || promotions ? (
                  <button className="link" onClick={reset}>
                    Show all posts
                  </button>
                ) : (
                  <button className="link" onClick={compose}>
                    Create the first post
                  </button>
                )}
              </Empty>
            )}
            {!feed.loading && !feed.error && feed.items.length > 0 && (
              <div className="status">
                {feed.cursor ? (
                  <button className="outline" onClick={feed.more}>
                    Load more posts
                  </button>
                ) : (
                  <button
                    className="link"
                    onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                  >
                    <ArrowUp size={16} /> Back to top
                  </button>
                )}
              </div>
            )}
          </section>
        </main>
        <aside className="right desktop-only">
          <Rewards {...rewardProps} />
          <Rankings entries={ranks} select={select} />
        </aside>
      </div>
      <button className="fab icon" aria-label="New post" onClick={compose}>
        <Plus size={23} />
      </button>
      {(modal === "login" || modal === "signup") && (
        <Auth
          initial={modal}
          close={close}
          onLogin={(person) => {
            setUser(person);
            close();
            notice("Welcome, " + person.name);
          }}
        />
      )}
      {modal === "profile" && user && (
        <Modal title="My profile" close={close}>
          <div className="row my-info">
            <Avatar person={user} size={52} />
            <div className="grow">
              <h3>{user.name}</h3>
              <p className="muted">@{user.username}</p>
            </div>
            <span className="row">
              <Coin />
              {user.points}
            </span>
          </div>
          <button className="row option" onClick={() => select(user.username)}>
            <UserRound size={18} /> My posts
          </button>
          <button
            className="row option"
            onClick={() => {
              reset();
              setSort("following");
              browse();
            }}
          >
            <Star size={18} /> Following ({user.following.length})
          </button>
          <button className="row option" onClick={logout}>
            <LogOut size={18} /> Log out
          </button>
        </Modal>
      )}
      {modal === "Tasks" && (
        <Modal title="Today’s tasks" close={close}>
          <Rewards {...rewardProps} />
          <p className="fineprint">
            Earn 100 points for your first post. Like and comment on another person’s post on the same
            day to earn 5 more, once per post. Daily tasks reset at midnight in India.
          </p>
        </Modal>
      )}
      {modal === "Leaderboard" && (
        <Modal title="Leaderboard" close={close}>
          <Rankings entries={ranks} select={select} full />
        </Modal>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  );
}
