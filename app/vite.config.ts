import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [react()],
	server: {
		port: 5173,
		strictPort: true,
		// The server holds the API key, so the page reaches it same-origin.
		proxy: { "/api": { target: "http://127.0.0.1:9800" } },
	},
});
