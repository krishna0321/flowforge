import { defineConfig } from "vite";
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-runtime",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
            {
              name: "canvas",
              test: /node_modules[\\/](@xyflow|d3-[^\\/]+|zustand)[\\/]/,
            },
          ],
        },
      },
    },
  },
});
