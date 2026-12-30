import * as LucideIcons from 'lucide-react'
import type { LucideProps } from 'lucide-react'

interface DynamicIconProps extends LucideProps {
  name?: string
  fallback?: React.ComponentType<LucideProps>
}

export function DynamicIcon({
  name = 'Tag',
  fallback: Fallback = LucideIcons.Tag,
  ...props
}: DynamicIconProps) {
  // Find icon in Lucide exports
  const IconComponent = (LucideIcons as unknown as Record<string, React.ComponentType<LucideProps>>)[name]

  if (!IconComponent) {
    return <Fallback {...props} />
  }

  return <IconComponent {...props} />
}
