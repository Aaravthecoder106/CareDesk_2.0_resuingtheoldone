'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Show, useUser } from '@/components/auth-context'
import { UserMenu } from '@/components/user-menu'
import { Logo } from '@/components/logo'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n/language-context'
import {
  LayoutDashboard,
  FolderOpen,
  MessageSquare,
  BarChart3,
  Users,
  Settings,
  Mail,
  CreditCard,
} from 'lucide-react'

export function Sidebar() {
  const pathname = usePathname()
  const { t } = useLanguage()
  const { user } = useUser()
  const [pendingHref, setPendingHref] = useState<string | null>(null)

  useEffect(() => {
    setPendingHref(null)
  }, [pathname])

  const isCaregiver = user?.role === 'caregiver' || user?.user_metadata?.elder_care_role === 'caregiver'

  const navItems = isCaregiver
    ? [
        { href: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
        { href: '/dashboard/family', label: 'Patients', icon: Users },
        { href: '/dashboard/analytics', label: 'Medical Stats', icon: BarChart3 },
        { href: '/dashboard/messages', label: t('nav.messages'), icon: Mail },
        { href: '/pricing', label: 'Pricing', icon: CreditCard },
        { href: '/dashboard/settings', label: t('nav.settings'), icon: Settings },
      ]
    : [
        { href: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
        { href: '/dashboard/reports', label: t('nav.reports'), icon: FolderOpen },
        { href: '/dashboard/messages', label: t('nav.messages'), icon: Mail },
        { href: '/dashboard/chat', label: t('nav.chat'), icon: MessageSquare },
        { href: '/dashboard/analytics', label: 'Medical Stats', icon: BarChart3 },
        { href: '/dashboard/family', label: 'Caregiver', icon: Users },
        { href: '/pricing', label: 'Pricing', icon: CreditCard },
        { href: '/dashboard/settings', label: t('nav.settings'), icon: Settings },
      ]

  return (
    <aside className="hidden w-60 shrink-0 border-r border-[#0F172A]/[0.08] bg-[#F4F0E8]/90 backdrop-blur-md lg:block">
      <div className="flex h-full flex-col">
        {/* Brand */}
        <div className="px-5 py-5 border-b border-[#0F172A]/[0.07] flex items-center justify-between">
          <Logo size="md" />
        </div>

        {/* Role pill */}
        <div className="px-4 pt-4 pb-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.1em] bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/15">
            <span className="size-1.5 rounded-full bg-[#0F766E]" />
            {isCaregiver ? 'Caregiver' : 'Patient'}
          </span>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 space-y-1 px-3 py-3">
          {navItems.map((item) => {
            const isPending = pendingHref === item.href
            const isActive =
              isPending ||
              (item.href === '/dashboard'
                ? pathname === '/dashboard'
                : pathname.startsWith(item.href))
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (item.href !== pathname) setPendingHref(item.href)
                }}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium transition-all duration-200',
                  isActive
                    ? 'bg-[#0F172A] text-[#FAF8F4] shadow-[0_6px_16px_rgba(15,23,42,0.14)]'
                    : 'text-[#475569] hover:bg-white/80 hover:text-[#0F172A]'
                )}
              >
                <item.icon className={cn('size-4 shrink-0', isActive ? 'text-[#5EEAD4]' : 'text-[#64748B]')} />
                <span>{item.label}</span>
                {isPending && (
                  <span className="ml-auto flex size-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#5EEAD4] opacity-75" />
                    <span className="relative inline-flex rounded-full size-2 bg-[#5EEAD4]" />
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        {/* Account */}
        <div className="border-t border-[#0F172A]/[0.07] p-3">
          <Show when="signed-in">
            <div className="flex items-center gap-2.5 rounded-xl bg-white/75 border border-[#0F172A]/[0.06] px-3 py-2 shadow-2xs">
              <UserMenu />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">
                  {user?.fullName || user?.firstName || t('nav.account')}
                </p>
                <p className="truncate text-[10.5px] text-[#64748B]">
                  {isCaregiver ? 'Caregiver Account' : 'Patient Account'}
                </p>
              </div>
            </div>
          </Show>
        </div>
      </div>
    </aside>
  )
}
