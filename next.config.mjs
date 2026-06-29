/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enable gzip compression for API responses and static assets
  compress: true,
  // Remove the X-Powered-By: Next.js header (minor security improvement)
  poweredByHeader: false,
};

export default nextConfig;
