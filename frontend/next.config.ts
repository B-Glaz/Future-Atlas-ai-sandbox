import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Monorepo: let Next trace files in ../shared.
  outputFileTracingRoot: path.join(__dirname, ".."),
};

export default nextConfig;
