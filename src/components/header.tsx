'use client'

import Link from 'next/link'
import { Show } from '@/components/auth-context'
import { UserMenu } from '@/components/user-menu'
import { Logo } from '@/components/logo'
import { useLanguage } from '@/lib/i18n/language-context'
import { Globe } from 'lucide-react'

export function Header() {
  const { locale, setLocale, t } = useLanguage()

  return (
    <header className="sticky top-0 z-50 bg-[#FAF8F4]/85 backdrop-blur-xl border-b border-[#0F172A]/[0.08]">
      <div className="mx-auto flex h-16 max-w-[1220px] items-center justify-between px-5 md:px-10">
        <Logo size="lg" />

        <Show when="signed-out">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
              className="inline-flex h-8 items-center justify-center rounded-lg px-2 text-sm font-medium transition-colors hover:bg-surface-container"
              title={locale === 'en' ? 'हिंदी में बदलें' : 'Switch to English'}
            >
              <Globe className="size-4" />
              <span className="ml-1 hidden sm:inline">{locale === 'en' ? 'हिंदी' : 'English'}</span>
            </button>
            <Link
              href="/sign-in"
              className="inline-flex h-8 items-center justify-center rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-surface-container sm:px-3"
            >
              {t('nav.signIn')}
            </Link>
            <Link
              href="/sign-up"
              className="btn-primary-gradient inline-flex h-8 items-center justify-center rounded-full px-4 text-sm font-bold sm:px-5"
            >
              {t('nav.getStarted')}
            </Link>
          </div>
        </Show>

        <Show when="signed-in">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
              className="inline-flex h-8 items-center justify-center rounded-lg px-2 text-sm font-medium transition-colors hover:bg-surface-container"
              title={locale === 'en' ? 'हिंदी में बदलें' : 'Switch to English'}
            >
              <Globe className="size-4" />
              <span className="ml-1 hidden sm:inline">{locale === 'en' ? 'हिंदी' : 'English'}</span>
            </button>
            <Link
              href="/dashboard"
              className="inline-flex h-8 items-center justify-center rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-surface-container sm:px-3"
            >
              <span className="hidden sm:inline">{t('nav.dashboard')}</span>
              <span className="sm:hidden">{t('nav.home')}</span>
            </Link>
            <UserMenu />
          </div>
        </Show>
      </div>
    </header>
  )
}
