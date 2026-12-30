import { useNavigate } from 'react-router-dom'
import { Settings, ChevronDown, ChevronRight } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useUserProfile } from '@/lib/queries'

interface Props {
  mobile?: boolean
}

export function UserNav({ mobile }: Props) {
  const navigate = useNavigate()
  const { data: profile } = useUserProfile()

  const userName = profile?.name || 'Owner'
  const userEmail = profile?.email || ''
  const userRole = profile?.role || 'Owner & Admin'
  const avatarColor = profile?.avatarColor || '#8B5CF6'
  const initials = userName
    ? userName
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'ZR'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {mobile ? (
          <button
            type="button"
            className="relative min-h-11 min-w-11 flex items-center justify-center rounded-full border border-border/80 hover:border-primary/50 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-ring"
            title="Profile & Settings"
            aria-label="Profile & Settings"
          >
            <div
              className="h-8 w-8 rounded-full flex items-center justify-center font-mono font-bold text-xs text-white shadow-xs"
              style={{ backgroundColor: avatarColor }}
            >
              {initials}
            </div>
            <span className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-card" />
          </button>
        ) : (
          <button
            type="button"
            className="min-h-11 flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg border border-border/70 hover:border-border hover:bg-muted/50 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-ring"
            title="Profile & Settings"
            aria-label="Profile & Settings"
          >
            <div className="relative">
              <div
                className="h-7 w-7 rounded-full flex items-center justify-center font-mono font-bold text-xs text-white shadow-xs"
                style={{ backgroundColor: avatarColor }}
              >
                {initials}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-1.5 ring-card" />
            </div>

            <div className="text-left hidden xl:flex flex-col justify-center max-w-36 truncate">
              <span className="font-mono text-xs font-bold text-foreground leading-none truncate">
                {userName}
              </span>
              <span className="text-[10px] font-mono text-muted-foreground leading-tight mt-0.5 truncate">
                {userRole}
              </span>
            </div>

            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground ml-0.5 shrink-0" aria-hidden="true" />
          </button>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className="w-64 p-2 bg-card border-border shadow-xl rounded-xl z-50 animate-in fade-in-0 zoom-in-95"
        align="end"
        sideOffset={8}
      >
        <div className="flex items-center gap-3 p-2.5 bg-muted/40 rounded-lg border border-border/60">
          <div
            className="h-10 w-10 rounded-full flex items-center justify-center font-mono font-bold text-sm text-white shadow-xs shrink-0"
            style={{ backgroundColor: avatarColor }}
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-mono text-xs font-bold text-foreground truncate">{userName}</h4>
            <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">
              {userEmail || userRole}
            </p>
            <p className="text-xs text-muted-foreground">Folio v{import.meta.env.FOLIO_VERSION}</p>
          </div>
        </div>

        <DropdownMenuSeparator className="my-1.5" />

        <DropdownMenuItem
          onClick={() => navigate('/settings')}
          className="min-h-11 flex items-center justify-between gap-2 px-3 py-2 text-xs font-mono font-semibold text-foreground hover:bg-muted rounded-lg cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <Settings className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span>Settings</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
