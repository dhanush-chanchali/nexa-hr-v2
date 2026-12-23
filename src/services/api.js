export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

let onSignedOut = () => {};
export const whenSignedOut = (fn) => { onSignedOut = fn; };

async function request(path, { method = "GET", body, raw } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method, credentials: "same-origin",
      headers: { "X-Requested-With": "nexa-hr", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check that it's running, then try again.");
  }
  if (res.ok) return res;
  const data = await res.json().catch(() => null);
  if (res.status === 401 && !path.startsWith("/auth/login")) onSignedOut();
  // The dev proxy answers 500 with no JSON when the API isn't running.
  throw new ApiError(res.status, data?.message || "Can't reach the server. Check that it's running, then try again.", data?.fields);
}

export const api = (path, options) => request(path, options).then((r) => r.json());
export const post = (path, body = {}) => api(path, { method: "POST", body });
export const put = (path, body = {}) => api(path, { method: "PUT", body });
export const del = (path) => api(path, { method: "DELETE" });

export async function download(path) {
  const res = await request(path);
  const header = res.headers.get("content-disposition") || "";
  const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(header)?.[1] || /filename="?([^";]+)/.exec(header)?.[1] || "download");
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}

export async function upload(file, purpose) {
  if (file.size > 10 * 1024 * 1024) throw new ApiError(413, "That file is too large. The limit is 10 MB.");
  return api(`/files?${new URLSearchParams({ name: file.name, purpose })}`, { method: "POST", raw: file });
}
