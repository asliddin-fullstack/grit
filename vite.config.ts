import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv, type PluginOption } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Plugin order matters: tailwind + tsconfig paths first, then TanStack Start,
// then Nitro (build only — emits a Cloudflare Workers bundle into .output/),
// and finally React.
export default defineConfig(({ command, mode }) => {
  const plugins: PluginOption[] = [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      // Use src/server.ts (our SSR error wrapper) as the server entry.
      server: { entry: "server" },
    }),
  ];

  if (command === "build") {
    // Writes .output/server/wrangler.json (merged with ./wrangler.jsonc) and
    // .wrangler/deploy/config.json so `npx wrangler deploy` works from the repo root.
    plugins.push(
      nitro({
        preset: "cloudflare-module",
        cloudflare: { nodeCompat: true, deployConfig: true },
        // Daily habit reminders, run by the cron trigger in wrangler.jsonc.
        plugins: [fileURLToPath(new URL("./src/push-cron.ts", import.meta.url))],
      }),
    );
  }

  plugins.push(viteReact());

  // Expose VITE_* vars to both the client and SSR bundles at build time.
  const define: Record<string, string> = {};
  for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), "VITE_"))) {
    define[`import.meta.env.${key}`] = JSON.stringify(value);
  }

  return {
    define,
    plugins,
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        // Loaded lazily by the attribute HUD; pre-bundled so dev does not reload the page.
        "three",
        "three/examples/jsm/postprocessing/EffectComposer.js",
        "three/examples/jsm/postprocessing/RenderPass.js",
        "three/examples/jsm/postprocessing/UnrealBloomPass.js",
        "three/examples/jsm/postprocessing/OutputPass.js",
        "three/examples/jsm/renderers/CSS2DRenderer.js",
      ],
    },
    server: { port: 8080 },
  };
});
