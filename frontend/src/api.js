const origin = (import.meta.env.VITE_API_URL || "http://127.0.0.1:5000").trim().replace(/\/+$/, "");
export const apiUrl = origin + "/api";
export const saveToken = (token) =>
  token ? sessionStorage.setItem("orbit-token", token) : sessionStorage.removeItem("orbit-token");
export const getToken = () => sessionStorage.getItem("orbit-token");

export async function api(path, { method = "GET", body, signal } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(apiUrl + path, {
      method,
      headers,
      signal,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new Error("Cannot reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token && token === getToken() && path !== "/auth/login") {
      saveToken(null);
      window.dispatchEvent(new Event("orbit-expired"));
    }
    throw new Error(data.message || "Request failed. Try again.");
  }
  return data;
}
export function relativeTime(value) {
  const minutes = Math.floor((Date.now() - Date.parse(value)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : minutes + " minutes ago";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : hours + " hours ago";
  const days = Math.floor(hours / 24);
  return days < 7
    ? days + (days === 1 ? " day ago" : " days ago")
    : new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
