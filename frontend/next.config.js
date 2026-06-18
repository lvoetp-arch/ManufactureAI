/** @type {import('next').NextConfig} */
const nextConfig = {
  // 本地開發時 proxy 到本機後端
  // 生產環境由 NEXT_PUBLIC_API_URL 環境變數指向 Railway
  ...(process.env.NODE_ENV === 'development' && {
    async rewrites() {
      return [
        {
          source: '/api/:path*',
          destination: 'http://localhost:8000/api/:path*',
        },
        {
          source: '/auth/:path*',
          destination: 'http://localhost:8000/auth/:path*',
        },
      ]
    },
  }),
}

module.exports = nextConfig
