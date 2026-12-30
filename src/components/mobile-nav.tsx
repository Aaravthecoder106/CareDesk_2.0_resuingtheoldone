'use client'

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
  Menu,
  X,
  Mail,
  CreditCard,
} from 'lucide-react'
import { useState, useEffect } from 'react'

export function MobileNav() {
  const pathname = usePathname()
  const { t } = useLanguage()
  const { user } = useUser()
  const [isOpen, setIsOpen] = useState(false)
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
    <>
      {/* Top bar for mobile */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#0F172A]/[0.08] bg-[#FAF8F4]/90 backdrop-blur-xl lg:hidden">
        <Logo size="md" />
        <div className="flex items-center gap-2">
          <Show when="signed-in">
            <UserMenu />
          </Show>
          <button
            onClick={() => setIsOpen(!isOpen)}
            aria-label="Toggle navigation menu"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#0F172A] hover:bg-[#0F172A]/[0.06] transition-colors"
          >
            {isOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {/* Dropdown menu */}
      {isOpen && (
        <div className="lg:hidden bg-[#FAF8F4]/98 backdrop-blur-xl border-b border-[#0F172A]/[0.08] px-4 py-3 shadow-sm">
          <nav className="space-y-1">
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
                    setIsOpen(false)
                  }}
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm font-medium transition-all duration-200',
                    isActive
                      ? 'bg-[#0F172A] text-[#FAF8F4] shadow-sm'
                      : 'text-[#475569] hover:bg-white hover:text-[#0F172A]'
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
        </div>
      )}
    </>
  )
}
