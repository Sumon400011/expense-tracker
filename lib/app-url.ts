export function getAppUrl(appUrl: string | undefined, path: string) {
  const base = (appUrl || "http://localhost:3000").replace(/\/+$/, "");
  const normalizedBase = /^https?:\/\//i.test(base) ? base : `https://${base}`;
  return `${normalizedBase}/${path.replace(/^\/+/, "")}`;
}
