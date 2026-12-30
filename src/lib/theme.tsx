import { ledger } from '@/lib/sync'
import { createContext, useContext, useEffect, useState } from 'react'

export type ThemeId =
  | 'obsidian'
  | 'slate'
  | 'oled'
  | 'nord-dark'
  | 'liquid-glass'
  | 'swiss'
  | 'cream'
  | 'nord-light'
  | 'frosted-light'

export type ThemeCategory = 'dark' | 'soft-dark' | 'light' | 'soft-light' | 'glass'

export interface ThemeMeta {
  id: ThemeId
  name: string
  category: ThemeCategory
  description: string
  isDark: boolean
  colors: {
    bg: string
    card: string
    primary: string
    accent: string
  }
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    category: 'dark',
    description: 'Deep purple & charcoal obsidian glow',
    isDark: true,
    colors: {
      bg: '#16161A',
      card: '#1F1F24',
      primary: '#8B5CF6',
      accent: '#10B981',
    },
  },
  {
    id: 'slate',
    name: 'Midnight Slate',
    category: 'dark',
    description: 'Classic high-contrast financial dark',
    isDark: true,
    colors: {
      bg: '#0A0E17',
      card: '#111827',
      primary: '#3B82F6',
      accent: '#10B981',
    },
  },
  {
    id: 'oled',
    name: 'OLED Pure Black',
    category: 'dark',
    description: 'True pitch black with cyber neon accents',
    isDark: true,
    colors: {
      bg: '#000000',
      card: '#0C0C0E',
      primary: '#38BDF8',
      accent: '#34D399',
    },
  },
  {
    id: 'nord-dark',
    name: 'Nordic Frost',
    category: 'soft-dark',
    description: 'Soft polar night slate, low visual fatigue',
    isDark: true,
    colors: {
      bg: '#242933',
      card: '#2E3440',
      primary: '#88C0D0',
      accent: '#A3BE8C',
    },
  },
  {
    id: 'swiss',
    name: 'Swiss Clean',
    category: 'light',
    description: 'Crisp high-contrast white & navy banking',
    isDark: false,
    colors: {
      bg: '#F8FAFC',
      card: '#FFFFFF',
      primary: '#1E40AF',
      accent: '#059669',
    },
  },
  {
    id: 'cream',
    name: 'Warm Cream & Paper',
    category: 'soft-light',
    description: 'Soft warm parchment and vintage sepia tones',
    isDark: false,
    colors: {
      bg: '#F7F5EE',
      card: '#FFFFFF',
      primary: '#0F766E',
      accent: '#B45309',
    },
  },
  {
    id: 'nord-light',
    name: 'Nordic Snow',
    category: 'soft-light',
    description: 'Cool glacier white & muted frost blue',
    isDark: false,
    colors: {
      bg: '#ECEFF4',
      card: '#FFFFFF',
      primary: '#5E81AC',
      accent: '#2E7D32',
    },
  },
  {
    id: 'liquid-glass',
    name: 'Liquid Glass (Dark)',
    category: 'glass',
    description: 'Translucent dark glass with electric sapphire neon glow',
    isDark: true,
    colors: {
      bg: '#0A0E1A',
      card: '#131B2E',
      primary: '#38BDF8',
      accent: '#10B981',
    },
  },
  {
    id: 'frosted-light',
    name: 'Frosted Glass (Light)',
    category: 'glass',
    description: 'Crisp acrylic white glass with indigo accents',
    isDark: false,
    colors: {
      bg: '#F1F5F9',
      card: '#FFFFFF',
      primary: '#6366F1',
      accent: '#0D9488',
    },
  },
]

interface ThemeContextType {
  theme: ThemeId
  current: ThemeMeta
  setTheme: (id: ThemeId) => void
  isDark: boolean
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'slate',
  current: THEMES[1],
  setTheme: () => null,
  isDark: true,
})

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(() => {
    const saved = ledger.getItem('folio_theme') as ThemeId
    if (saved && THEMES.some((t) => t.id === saved)) {
      return saved
    }
    return 'obsidian' // default to requested Obsidian theme or slate
  })

  const current = THEMES.find((t) => t.id === theme) || THEMES[0]

  useEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-theme', theme)

    if (current.isDark) {
      root.classList.add('dark')
      root.classList.remove('light')
    } else {
      root.classList.add('light')
      root.classList.remove('dark')
    }

    ledger.setItem('folio_theme', theme)
  }, [theme, current])

  return (
    <ThemeContext value={{ theme, current, setTheme: setThemeState, isDark: current.isDark }}>
      {children}
    </ThemeContext>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
