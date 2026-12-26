import { useEffect, useRef, useState } from "react";
import { X, UserRound, Eye, EyeOff, Star, LoaderCircle } from "lucide-react";
import { api, saveToken } from "./api";

export function Avatar({ person, size = 44 }) {
  const initials = person?.name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => Array.from(s)[0])
    .join("")
    .toUpperCase();
  const index = (person?.username.charCodeAt(0) || 0) % 5;
  return (
    <span className={"avatar av" + index} aria-hidden="true" style={{ "--size": size + "px" }}>
      {person?.avatar ? (
        <span className="avatar-symbol">{person.avatar}</span>
      ) : (
        initials || <UserRound size={size * 0.55} />
      )}
    </span>
  );
}
export function Coin() {
  return (
    <span className="coin">
      <Star size={13} fill="currentColor" strokeWidth={2.6} />
    </span>
  );
}
export function Loader() {
  return <LoaderCircle className="spin" aria-label="Loading" size={19} />;
}
export function Modal({ title, children, close, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <div className="row between modal-header">
          <h2>{title}</h2>
          <button className="icon close" aria-label="Close" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Auth({ initial, onLogin, close }) {
  const [signup, setSignup] = useState(initial === "signup");
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setSuccess("");
    setBusy(true);
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (signup) {
        const result = await api("/auth/signup", { method: "POST", body });
        setSuccess(result.message);
        setSignup(false);
        setPassword("");
        setVisible(false);
      } else {
        const result = await api("/auth/login", { method: "POST", body });
        saveToken(result.token);
        onLogin(result.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={signup ? "Create account" : "Log in"} close={close}>
      <form className="auth" onSubmit={submit}>
        {success ? (
          <p role="status" className="success">
            {success}
          </p>
        ) : (
          <p className="muted">
            {signup
              ? "Choose a name for your public posts."
              : "Log in to post, comment and earn daily points."}
          </p>
        )}
        {signup && (
          <>
            <label>
              Display name
              <input
                name="name"
                autoComplete="name"
                maxLength={36}
                required
                placeholder="Your name"
              />
            </label>
            <label>
              Username
              <input
                name="username"
                autoComplete="username"
                pattern="[a-zA-Z0-9_]{3,20}"
                required
                maxLength={20}
                title="3–20 letters, numbers or underscores"
                placeholder="your_handle"
              />
            </label>
          </>
        )}
        <label>
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <span className="password">
            <input
              type={visible ? "text" : "password"}
              name="password"
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={8}
              maxLength={128}
              required
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="icon"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? <Loader /> : signup ? "Sign up" : "Log in"}
        </button>
        <p className="auth-alt">
          {signup ? "Have an account? " : "New to Orbit? "}
          <button
            className="link"
            type="button"
            disabled={busy}
            onClick={() => {
              setSignup(!signup);
              setError("");
              setSuccess("");
              setVisible(false);
              setPassword("");
            }}
          >
            {signup ? "Log in" : "Sign up"}
          </button>
        </p>
      </form>
    </Modal>
  );
}
export function Empty({ title, children }) {
  return (
    <section className="empty">
      <svg width="68" height="70" viewBox="0 0 72 76" aria-hidden="true">
        <path d="M9 40v23l27 9 27-9V40L36 30Z" fill="#7089ab" />
        <path d="M9 40v23l27 9V49Z" fill="#9eb5d3" />
        <path
          d="m9 40 27 9-7 11L2 50Zm54 0-27 9 7 11 27-10ZM9 40 3 29l25-8 8 9Zm54 0 6-11-25-8-8 9Z"
          fill="#c1d2e8"
        />
        <path
          d="M31 36C7 9 57 28 50 11Q47 4 37 8"
          fill="none"
          stroke="#477ee6"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="3 4"
        />
        <path d="m34 7 8-5-2 7 3 5Z" fill="#a8bddc" />
      </svg>
      <h3>{title}</h3>
      {children}
    </section>
  );
}
