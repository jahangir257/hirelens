/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverComponentsExternalPackages: ["pdf-parse", "mammoth", "ioredis", "bcryptjs"] },
};
export default nextConfig;
