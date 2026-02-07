import path from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, path.resolve(__dirname, "..", ".."), "");

    return {
        plugins: [
            react()
        ],
        envDir: path.resolve(__dirname, "..", ".."),
        resolve: {
            alias: {
                "@": path.resolve(__dirname, "src"),
                "@ns-cad/sketcher-ui": path.resolve(__dirname, "../../packages/sketcher-ui/src"),
                "@ns-cad/sketcher-core": path.resolve(__dirname, "../../packages/sketcher-core/src")
            }
        },
        server: {
            port: 5173
        }
    };
});
