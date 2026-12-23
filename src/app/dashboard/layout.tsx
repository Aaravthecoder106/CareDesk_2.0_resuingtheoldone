import { Sidebar } from '@/components/sidebar'
import { MobileNav } from '@/components/mobile-nav'
import { FeedbackWidget } from '@/components/feedback-widget'
import { GuestMigration } from '@/components/guest-migration'

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex h-[100dvh] overflow-hidden bg-[#FAF8F4] text-[#0F172A]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <MobileNav />
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#FAF8F4] cd-grid-pattern">
          <div className="pb-[max(2rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </main>
      </div>
      <FeedbackWidget />
      <GuestMigration />
    </div>
  )
}
