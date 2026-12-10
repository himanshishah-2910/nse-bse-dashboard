/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["yahoo-finance2"],
  async redirects() { return [{ source: "/game", destination: "/ai-picks", permanent: false }]; },
};
export default nextConfig;
