import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Cloudscape ships "Open Sans" as the default font token and as the fallback in every
// var(--font-family-*, ...). Where a component renders before the theme token applies, English
// shows in Open Sans. Rename it to Ember Modern in Cloudscape's CSS and JS (the word only, so the
// surrounding quotes and escapes stay valid), and fail the build if any copy survives.
function noOpenSans(): Plugin {
  return {
    name: "no-open-sans",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0].replace(/\\/g, "/");
      if (!file.includes("/node_modules/@cloudscape-design/") || !code.includes("Open Sans")) return null;
      return { code: code.replace(/\bOpen Sans\b/g, "Ember Modern Text UI"), map: null };
    },
    generateBundle(_, bundle) {
      const text = (f: (typeof bundle)[string]) =>
        f.type === "chunk" ? f.code : typeof f.source === "string" ? f.source : new TextDecoder().decode(f.source);
      const left = Object.values(bundle).filter((f) => /\.(css|js|html)$/.test(f.fileName) && text(f).includes("Open Sans"));
      if (left.length) this.error(`"Open Sans" still in ${left.map((f) => f.fileName).join(", ")}`);
    },
  };
}

export default defineConfig({
  plugins: [react(), noOpenSans()],
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
