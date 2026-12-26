import { useState, useEffect, useRef, useCallback } from "react";
import { api, apiUrl } from "./api";

function merge(items, updates) {
  const map = new Map(items.map((post) => [post._id, post]));
  for (const post of updates) {
    if ((map.get(post._id)?.revision ?? -1) <= post.revision) map.set(post._id, post);
  }
  return Array.from(map.values());
}
export function useFeed({ sort, author, promotions, query, postId, user }) {
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const activeRequest = useRef();
  const following = sort === "following" ? user?.following.join(",") : "";
  const viewer = user?.username;
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const load = useCallback(
    async (page) => {
      activeRequest.current?.abort();
      const request = new AbortController();
      activeRequest.current = request;
      setLoading(true);
      setError("");
      if (!page) {
        setItems([]);
        setCursor(null);
      }
      const params = new URLSearchParams({ sort });
      if (author) params.set("author", author);
      if (query) params.set("q", query);
      if (promotions) params.set("promoted", "true");
      if (page) params.set("cursor", page);
      try {
        const path = postId ? "/posts/" + encodeURIComponent(postId) : "/posts?" + params;
        const data = await api(path, { signal: request.signal });
        if (request.signal.aborted) return;
        setItems((old) => merge(old, postId ? [data.post] : data.posts));
        setCursor(data.next || null);
      } catch (err) {
        if (!request.signal.aborted) setError(err.message);
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    },
    [sort, query, author, promotions, postId, viewer, following],
  );

  useEffect(() => {
    load(null);
    return () => activeRequest.current?.abort();
  }, [load, version]);

  const patch = useCallback(
    (post) =>
      setItems((old) => (old.some((item) => item._id === post._id) ? merge(old, [post]) : old)),
    [],
  );
  useEffect(() => {
    const stream = new EventSource(apiUrl + "/events");
    stream.onmessage = (event) => {
      const { type, post } = JSON.parse(event.data);
      if (
        type === "created" &&
        !postId &&
        !query &&
        (!author || post.author.username === author) &&
        (!promotions || post.promoted) &&
        (sort === "all" ||
          (sort === "following" && following?.split(",").includes(post.author.username)))
      ) {
        setItems((old) => merge([post], old));
      } else patch(post);
    };
    return () => stream.close();
  }, [patch, sort, postId, author, promotions, query, following]);
  return { items, loading, error, cursor, reload, more: () => load(cursor), patch };
}
