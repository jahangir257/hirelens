/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  experimental: {
    serverComponentsExternalPackages: [
      "pdf-parse",
      "mammoth",
      "ioredis",
      "bcryptjs",
    ],
  },
};

export default nextConfig;
