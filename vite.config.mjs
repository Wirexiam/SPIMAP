import { defineConfig } from "vite";
function embedRoute(server) {
  server.middlewares.use((req, _res, next) => {
    if (req.url?.split("?")[0] === "/embed")
      req.url = req.url.replace("/embed", "/embed.html");
    next();
  });
}
export default defineConfig({
  plugins: [
    {
      name: "spimap-embed",
      configureServer: embedRoute,
      configurePreviewServer: embedRoute,
    },
  ],
  build: {
    rolldownOptions: { input: { main: "index.html", embed: "embed.html" } },
  },
});
