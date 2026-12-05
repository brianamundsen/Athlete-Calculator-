// IndexNow: after each successful production deploy, tell Bing, DuckDuckGo,
// Yandex and other IndexNow engines which pages changed, so they recrawl them
// within hours instead of days. Never fails the build.
//
// - Changed pages = src/*.njk files modified or created since the last deploy,
//   mapped to the canonical URL found in the built HTML.
// - If this plugin itself changed (first rollout), submit the whole sitemap.
const fs = require("fs");
const path = require("path");

const HOST = "athletecalculator.com";
const KEY = "4ee3e62a388281bddbddbe5141e5641f";
const ENDPOINT = "https://api.indexnow.org/indexnow";

function canonicalFor(publishDir, njkPath) {
  const name = path.basename(njkPath, ".njk");
  const candidates = name === "index"
    ? [path.join(publishDir, "index.html")]
    : [path.join(publishDir, name + ".html"), path.join(publishDir, name, "index.html")];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const m = fs.readFileSync(file, "utf8").match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/);
    if (m) return m[1];
  }
  return null;
}

function sitemapUrls(publishDir) {
  const file = path.join(publishDir, "sitemap.xml");
  if (!fs.existsSync(file)) return [];
  return [...fs.readFileSync(file, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

module.exports = {
  async onSuccess({ utils, constants }) {
    try {
      if (process.env.CONTEXT !== "production") {
        console.log(`IndexNow: skipped (context ${process.env.CONTEXT})`);
        return;
      }
      const publishDir = constants.PUBLISH_DIR;
      const changed = [...utils.git.modifiedFiles, ...utils.git.createdFiles];

      let urls;
      if (changed.some((f) => f.startsWith("netlify/plugins/indexnow/"))) {
        urls = sitemapUrls(publishDir);
        console.log(`IndexNow: plugin changed, submitting full sitemap (${urls.length} URLs)`);
      } else {
        const pages = changed.filter((f) => /^src\/[^/]+\.njk$/.test(f));
        urls = [...new Set(pages.map((p) => canonicalFor(publishDir, p)).filter(Boolean))];
        // Hub pages list new articles, so resubmit them whenever an article is added.
        if (utils.git.createdFiles.some((f) => /^src\/[^/]+\.njk$/.test(f))) {
          urls.push(`https://${HOST}/articles`, `https://${HOST}/`);
          urls = [...new Set(urls)];
        }
      }
      urls = urls.filter((u) => u.startsWith(`https://${HOST}`)).slice(0, 10000);
      if (!urls.length) {
        console.log("IndexNow: no page changes to submit");
        return;
      }

      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: HOST,
          key: KEY,
          keyLocation: `https://${HOST}/${KEY}.txt`,
          urlList: urls,
        }),
      });
      const summary = `IndexNow: submitted ${urls.length} URL(s), HTTP ${res.status}`;
      console.log(summary);
      urls.forEach((u) => console.log("  " + u));
      utils.status.show({ title: "IndexNow", summary });
    } catch (err) {
      console.log(`IndexNow: submission failed (${err.message}); deploy unaffected`);
    }
  },
};
