// Deletes Netlify Forms submissions (donation slips, feedback and their uploaded files) older than 90 days, every
// night, so the copies kept by Netlify follow the same 90 days as the Supabase rows (issue #9). Spam is deleted too.
// Settings (Netlify → Site configuration → Environment variables, never in the code):
//   NETLIFY_PURGE_TOKEN  a Netlify personal access token (User settings → Applications → Personal access tokens)
// Without it the function does nothing and says so in the function log. The site is the one it runs on.

const DAYS = 90;
const FORMS = ["donation", "feedback"];
const API = "https://api.netlify.com/api/v1";

export default async (req, context) => {
  const token = process.env.NETLIFY_PURGE_TOKEN, site = context?.site?.id || process.env.SITE_ID;
  if (!token || !site) { console.warn("purge-forms: NETLIFY_PURGE_TOKEN (or the site id) is missing; nothing deleted"); return new Response("not set up", { status: 200 }); }
  const api = async (path, method = "GET") => {
    const r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    return method === "GET" ? r.json() : null;
  };
  const cutoff = Date.now() - DAYS * 86400000;
  const counts = {};
  for (const form of (await api(`/sites/${site}/forms`)).filter((f) => FORMS.includes(f.name))) {
    const doomed = [];
    for (const state of ["", "spam"]) { // (verified submissions, then spam: spam goes whatever its age)
      for (let p = 1; ; p++) { // (all pages first, deleting after: deleting while paging would shift the pages)
        const page = await api(`/forms/${form.id}/submissions?per_page=100&page=${p}${state ? `&state=${state}` : ""}`);
        doomed.push(...page.filter((s) => state === "spam" || Date.parse(s.created_at) < cutoff).map((s) => s.id));
        if (page.length < 100) break;
      }
    }
    for (const id of doomed) await api(`/submissions/${id}`, "DELETE");
    counts[form.name] = doomed.length;
  }
  console.log("purge-forms: deleted", JSON.stringify(counts));
  return new Response(JSON.stringify(counts), { status: 200 });
};

export const config = { schedule: "@daily" };
