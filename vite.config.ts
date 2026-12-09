import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

/** Opens the connection to Supabase while the page is still loading, so the first data request starts sooner. */
function preconnectSupabase(url: string | undefined): Plugin {
  return {
    name: "preconnect-supabase",
    transformIndexHtml() {
      try {
        const origin = new URL(url ?? "").origin;
        return [{ tag: "link", attrs: { rel: "preconnect", href: origin, crossorigin: "" }, injectTo: "head-prepend" }];
      } catch {
        return [];
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [react(), tailwindcss(), preconnectSupabase(env.VITE_SUPABASE_URL)],
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "./src") },
    },
    build: {
      // React and the Supabase client change rarely, so they get their own cached file between releases.
      rollupOptions: {
        output: {
          manualChunks: (id) => (/node_modules[\/](react|react-dom|scheduler)[\/]/.test(id) ? "react" : undefined),
        },
      },
    },
    server: { host: "0.0.0.0", port: parseInt(process.env.PORT || "8443"), strictPort: true },
    preview: { host: "0.0.0.0", port: parseInt(process.env.PORT || "8443") },
  };
});
