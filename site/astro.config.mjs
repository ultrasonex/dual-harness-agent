import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";

const base = "/dual-harness-agent";
const repo = "https://github.com/ultrasonex/dual-harness-agent/blob/main/";

/** In MDX, "/build/loop" means a page of this site and "repo:labs/README.md" means a file in the repository. */
function links() {
  const visit = (node) => {
    const props = node.type === "element" && node.tagName === "a" ? node.properties : null;
    if (props?.href?.startsWith("/")) props.href = base + props.href;
    if (props?.href?.startsWith("repo:")) props.href = repo + props.href.slice(5);
    node.children?.forEach(visit);
  };
  return visit;
}

export default defineConfig({
  site: "https://ultrasonex.github.io",
  base,
  integrations: [react(), mdx()],
  markdown: {
    rehypePlugins: [links],
    shikiConfig: { themes: { light: "github-light-high-contrast", dark: "github-dark-high-contrast" }, defaultColor: "light-dark()" },
  },
});
