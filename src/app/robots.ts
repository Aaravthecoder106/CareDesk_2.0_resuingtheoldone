import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/about', '/privacy', '/sign-in', '/sign-up'],
        disallow: ['/dashboard/', '/api/', '/preview/'],
      },
    ],
    sitemap: 'https://www.caredesk.site/sitemap.xml',
  }
}
