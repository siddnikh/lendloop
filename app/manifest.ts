import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LendLoop",
    short_name: "LendLoop",
    description: "Borrow what you need. Lend what you don’t.",
    start_url: "/tools",
    display: "standalone",
    background_color: "#FDFDFA",
    theme_color: "#FDCD1D",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
