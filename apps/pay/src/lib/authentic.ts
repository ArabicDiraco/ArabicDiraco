export interface AuthenticNavItem {
  href: string;
  label: string;
}

export const AUTHENTIC_NAV: AuthenticNavItem[] = [
  { href: '/authentic', label: 'Overview' },
  { href: '/authentic/how-it-works', label: 'How it works' },
  { href: '/authentic/approvals', label: 'Login & Approvals' },
  { href: '/authentic/identity', label: 'Identity & Wallet' },
  { href: '/authentic/security', label: 'Security' }
];

export interface AuthenticScreen {
  id: '01-home' | '02-codes' | '03-approve' | '04-scan' | '05-devices' | '06-identity';
  label: string;
  text: string;
  alt: string;
  href: string;
}

export const AUTHENTIC_SCREENS: AuthenticScreen[] = [
  {
    id: '01-home',
    label: 'Home & Security score',
    text: 'Your security score, quick actions, verification status and protected accounts in one overview.',
    alt: 'AUTHENTIC Home screen showing 75% security score, Scan QR, Add account and Quick actions',
    href: '/authentic/how-it-works'
  },
  {
    id: '02-codes',
    label: 'Two-step codes',
    text: 'RFC 6238 6–8 digit codes stored in the iOS Keychain on this device only, with 60-second clipboard clear.',
    alt: 'AUTHENTIC Authenticator screen listing TOTP codes with countdown rings',
    href: '/authentic/how-it-works#authenticator'
  },
  {
    id: '03-approve',
    label: 'Log in & Payment approvals',
    text: 'Compare the match code, check device, IP and amount, and approve with Face ID and the Secure Enclave.',
    alt: 'AUTHENTIC Security Approval screen showing code K7Q-4M2 and Face ID approval button',
    href: '/authentic/approvals'
  },
  {
    id: '04-scan',
    label: 'One QR scanner',
    text: 'Scan two-step setup codes, website login QR codes, or EU Wallet offers and share requests.',
    alt: 'AUTHENTIC QR Code scanner screen for two-step setup and login codes',
    href: '/authentic/approvals#channels'
  },
  {
    id: '05-devices',
    label: 'Trusted Devices',
    text: 'See every active iPhone or iPad signed in to your account and revoke access in one tap.',
    alt: 'AUTHENTIC Trusted Devices screen showing active devices and Revoke Access action',
    href: '/authentic/security#devices'
  },
  {
    id: '06-identity',
    label: 'Verify Your Identity',
    text: 'Scan a passport, UAE Emirates ID, European ID card or residence permit directly on your device.',
    alt: 'AUTHENTIC Verify Your Identity screen with Passport, UAE Emirates ID and European ID options',
    href: '/authentic/identity'
  }
];
