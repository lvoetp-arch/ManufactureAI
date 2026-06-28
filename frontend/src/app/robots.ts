import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/landing', '/pricing', '/'],
        disallow: ['/dashboard', '/rfq', '/quote', '/orders', '/finance',
                   '/customers', '/factories', '/products', '/purchases',
                   '/inquiry', '/settings', '/register', '/login', '/api/'],
      },
    ],
    sitemap: 'https://app.akashicnavi.com/sitemap.xml',
    host: 'https://app.akashicnavi.com',
  }
}
