import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { Header } from '@/components/header'
import { LegalFooter } from '@/components/legal-footer'
import { PricingView } from '@/components/pricing-view'

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'CareDesk plans in INR (India via Razorpay) and USD (Global via Dodo Payments). Start free forever and upgrade as your family grows.',
}

export default async function PricingPage() {
  const hdrs = await headers()
  const country =
    hdrs.get('x-vercel-ip-country') ||
    hdrs.get('cf-ipcountry') ||
    ''
  const initialRegion = country.toUpperCase() === 'IN' ? 'IN' : 'GLOBAL_NRI'

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F172A]">
      <Header />
      <main className="px-5 py-16 sm:py-20 sm:px-6 lg:px-8">
        <PricingView initialRegion={initialRegion} />
      </main>
      <LegalFooter />
    </div>
  )
}
