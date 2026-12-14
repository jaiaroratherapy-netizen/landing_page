import type { Metadata, Viewport } from 'next'
import { Sukoon } from './Sukoon'

export const metadata: Metadata = {
  title: 'Sukoon: small things to try when it’s a lot',
  description: 'Pick what you’re feeling and follow one short, gentle exercise. Free, no sign-up, and nothing you type leaves your phone. By Kirana Counselling.',
  alternates: { canonical: 'https://sukoon.kiranacounselling.com/' },
}
export const viewport: Viewport = { themeColor: '#A62B4E', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function Page() {
  return <Sukoon />
}
