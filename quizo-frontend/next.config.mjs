/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enable static HTML export for Capacitor Android packaging
  output: "export",
  // Emit folder-based routes (/home/index.html) for clean Capacitor/static hosting
  trailingSlash: true,
  // Disable Next.js image optimization server since static export has no Node image server
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
