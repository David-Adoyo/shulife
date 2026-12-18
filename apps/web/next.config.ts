import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  trailingSlash: true,
  transpilePackages: ["@shulife/core", "@shulife/demo", "@shulife/db", "@shulife/integrations"],
  serverExternalPackages: ["pg"],
  // Document uploads (masterplan v3 §9) go through a server action; files are capped at 4 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
};

export default nextConfig;
