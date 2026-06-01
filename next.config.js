/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Produce a standalone server build for the Docker image.
  output: "standalone",
  // Keep heavy server-only packages external to the bundle.
  experimental: {
    serverComponentsExternalPackages: [
      "@prisma/client",
      "prisma",
      "pdf-parse",
      "mammoth",
      "bcryptjs",
    ],
  },
};

module.exports = nextConfig;
