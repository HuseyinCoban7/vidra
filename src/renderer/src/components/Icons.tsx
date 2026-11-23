import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function base(children: ReactNode, { size = 18, ...rest }: IconProps): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const IconDownload = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M12 4v11" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 20h14" />
    </>,
    p
  )
export const IconQueue = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M4 6h11M4 12h11M4 18h7" />
      <path d="m16 15 4 3-4 3z" fill="currentColor" stroke="none" />
    </>,
    p
  )
export const IconHistory = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
      <path d="M3 4v4h4" />
      <path d="M12 8v4l3 2" />
    </>,
    p
  )
export const IconSettings = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>,
    p
  )
export const IconLink = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>,
    p
  )
export const IconRadar = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 12 18 6" />
    </>,
    p
  )
export const IconPause = (p: IconProps): React.JSX.Element => base(<path d="M9 5v14M15 5v14" />, p)
export const IconPlay = (p: IconProps): React.JSX.Element =>
  base(<path d="M7 5v14l12-7z" fill="currentColor" stroke="none" />, p)
export const IconRetry = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.7" />
      <path d="M20 4v5h-5" />
    </>,
    p
  )
export const IconTrash = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
    </>,
    p
  )
export const IconFolder = (p: IconProps): React.JSX.Element =>
  base(<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />, p)
export const IconClose = (p: IconProps): React.JSX.Element =>
  base(<path d="M6 6l12 12M18 6 6 18" />, p)
export const IconCheck = (p: IconProps): React.JSX.Element => base(<path d="m5 12 5 5 9-10" />, p)
export const IconAlert = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 10v4M12 17v.5" />
    </>,
    p
  )
export const IconBolt = (p: IconProps): React.JSX.Element =>
  base(<path d="M13 2 4 14h7l-1 8 9-12h-7z" />, p)
export const IconIncognito = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M3 11h18" />
      <path d="M5 11l2-6h10l2 6" />
      <circle cx="7.5" cy="16" r="3" />
      <circle cx="16.5" cy="16" r="3" />
      <path d="M10.5 16h3" />
    </>,
    p
  )
export const IconBack = (p: IconProps): React.JSX.Element => base(<path d="m15 5-7 7 7 7" />, p)
export const IconForward = (p: IconProps): React.JSX.Element => base(<path d="m9 5 7 7-7 7" />, p)
export const IconLock = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>,
    p
  )
export const IconExpand = (p: IconProps): React.JSX.Element =>
  base(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />, p)
export const IconCollapse = (p: IconProps): React.JSX.Element =>
  base(<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />, p)
export const IconMusic = (p: IconProps): React.JSX.Element =>
  base(
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </>,
    p
  )

/** Uygulama işareti: nehir üstünde aşağı bakan oynat üçgeni ("vidra" = su samuru). */
export function Logo({ size = 36 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="lg-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2B2660" />
          <stop offset="1" stopColor="#100E26" />
        </linearGradient>
        <linearGradient id="lg-tri" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD98A" />
          <stop offset="1" stopColor="#FF9A2E" />
        </linearGradient>
        <linearGradient id="lg-wave" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8B7CFF" />
          <stop offset="1" stopColor="#7FE0FF" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="17" fill="url(#lg-bg)" />
      <path
        d="M22 21h20l-10 16z"
        fill="url(#lg-tri)"
        stroke="url(#lg-tri)"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <path
        d="M16 46c3-3 6-3 9 0s6 3 9 0 6-3 9 0 4 2 5 1"
        fill="none"
        stroke="url(#lg-wave)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M22 51c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1 5 0"
        fill="none"
        stroke="#8B7CFF"
        strokeOpacity="0.55"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}
