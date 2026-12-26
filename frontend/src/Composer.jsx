import { useRef, useState } from "react";
import {
  Camera,
  Smile,
  AlignLeft,
  Megaphone,
  SendHorizontal,
  X,
  CheckCircle2,
  Star,
} from "lucide-react";
import { api } from "./api";
import { Loader } from "./shared";

export default function Composer({
  user,
  requireLogin,
  textarea,
  promotions,
  setPromotions,
  published,
}) {
  const file = useRef(null);
  const [text, setText] = useState("");
  const [image, setImage] = useState(null);
  const [emoji, setEmoji] = useState(false);
  const [boost, setBoost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const posted = user?.daily.posted;

  function chooseImage(event) {
    const input = event.target.files[0];
    event.target.value = "";
    if (!input) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(input.type) ||
      input.size > 5 * 1024 * 1024
    ) {
      setError("Choose a JPEG, PNG or WebP up to 5 MB.");
      return;
    }
    const reader = new FileReader();
    setBusy(true);
    setError("");
    reader.onload = () => setImage(reader.result);
    reader.onerror = () => setError("Unable to read the image.");
    reader.onloadend = () => setBusy(false);
    reader.readAsDataURL(input);
  }
  function insert(value) {
    const el = textarea.current;
    const at = el.selectionStart;
    const next = text.slice(0, at) + value + text.slice(el.selectionEnd);
    if (next.length <= 2000) setText(next);
    setEmoji(false);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at + value.length, at + value.length);
    });
  }
  async function submit() {
    if (!requireLogin() || busy) return;
    if (!text.trim() && !image) {
      setError("Write something or add an image.");
      textarea.current.focus();
      return;
    }
    setBusy(true);
    setError("");
    setEmoji(false);
    try {
      const result = await api("/posts", { method: "POST", body: { text, image, promoted: boost } });
      setText("");
      setImage(null);
      setBoost(false);
      published(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel composer">
      <div className="row between">
        <h2>Create Post</h2>
        <div className="segments">
          {["All Posts", "Promotions"].map((title, i) => (
            <button key={title} aria-pressed={promotions === !!i} onClick={() => setPromotions(!!i)}>
              {title}
            </button>
          ))}
        </div>
      </div>
      <div className={"notice row" + (posted ? " success" : "")}>
        {posted ? (
          <CheckCircle2 size={16} />
        ) : (
          <span className="tiny-star">
            <Star size={10} fill="currentColor" />
          </span>
        )}
        {posted ? "First post bonus earned today!" : "First post of the day gets +100 Points!"}
      </div>
      <textarea
        ref={textarea}
        value={text}
        maxLength={2000}
        rows={2}
        aria-label="Post text"
        placeholder="What's on your mind?"
        onChange={(e) => {
          setText(e.target.value);
          setError("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
        }}
      />
      {image && (
        <div className="preview">
          <img alt="Attachment preview" src={image} />
          <button onClick={() => setImage(null)} aria-label="Remove attachment">
            <X size={17} />
          </button>
        </div>
      )}
      {text.length > 1750 && <p className="counter">{text.length} / 2000</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {boost && <p className="promoting">This post will also appear in Promotions.</p>}
      {emoji && (
        <div className="emoji-picker">
          {["😀", "😂", "😍", "🥳", "❤️", "🎉", "👍", "🙏", "🔥", "✨", "🚀", "🌸"].map((symbol) => (
            <button key={symbol} onClick={() => insert(symbol)}>
              {symbol}
            </button>
          ))}
        </div>
      )}
      <div className="row tools">
        <input
          type="file"
          ref={file}
          hidden
          accept="image/jpeg,image/png,image/webp"
          onChange={chooseImage}
        />
        <button
          className="icon"
          title="Add image"
          aria-label="Add image"
          onClick={() => file.current.click()}
          disabled={busy}
        >
          <Camera />
        </button>
        <button
          className="icon"
          title="Emoji"
          aria-label="Emoji"
          onClick={() => setEmoji(!emoji)}
          aria-expanded={emoji}
        >
          <Smile />
        </button>
        <button
          className="icon"
          title="Add bullet"
          aria-label="Add bullet"
          onClick={() => insert(text ? "\n• " : "• ")}
        >
          <AlignLeft />
        </button>
        <button
          className="promote row"
          aria-pressed={boost}
          title="Label as a promotion"
          onClick={() => setBoost(!boost)}
        >
          <Megaphone size={21} />
          Promote
        </button>
        <button className="post-btn row" disabled={busy} onClick={submit}>
          {busy ? <Loader /> : <SendHorizontal size={19} fill="currentColor" />} Post
        </button>
      </div>
    </section>
  );
}
