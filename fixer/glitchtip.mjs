const { GLITCHTIP_URL = "http://localhost:8000", GLITCHTIP_TOKEN, GLITCHTIP_ORG, GLITCHTIP_PROJECT } = process.env;

async function api(path, init = {}) {
  const res = await fetch(`${GLITCHTIP_URL}/api/0/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${GLITCHTIP_TOKEN}`, "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error(`GlitchTip ${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

export const listUnresolved = () =>
  api(`projects/${GLITCHTIP_ORG}/${GLITCHTIP_PROJECT}/issues/?query=is:unresolved`);
export const latestEvent = (id) => api(`issues/${id}/events/latest/`);
export const resolveIssue = (id) => api(`issues/${id}/`, { method: "PUT", body: JSON.stringify({ status: "resolved" }) });
export const commentIssue = (id, text) =>
  api(`issues/${id}/comments/`, { method: "POST", body: JSON.stringify({ data: { text } }) });
