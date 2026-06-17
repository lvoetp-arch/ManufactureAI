/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow cross-origin requests to the FastAPI backend during development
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
}

module.exports = nextConfig
