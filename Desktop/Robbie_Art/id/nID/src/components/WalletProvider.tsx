'use client';

import React, { ReactNode, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider, type State } from 'wagmi';
import { createAppKit } from '@reown/appkit/react';
import { projectId, networks, wagmiAdapter, wagmiConfig } from '@/lib/wagmi';

// Initialise Reown AppKit (WalletConnect) once
createAppKit({
  adapters: [wagmiAdapter],
  projectId,
  networks: networks as any,
  defaultNetwork: networks[0] as any,
  metadata: {
    name: 'Neuriy nID',
    description: 'Neuriy — Identity & Auth',
    url: 'https://id.neuriy.com',
    icons: ['/img/219251487.png'],
  },
  features: {
    analytics: false,
    email: false,
    socials: [],
  },
  themeMode: 'dark',
  themeVariables: {
    '--w3m-accent': '#7c3aed',
    '--w3m-border-radius-master': '12px',
  },
});

const queryClient = new QueryClient();

export default function WalletProvider({
  children,
  initialState,
}: {
  children: ReactNode;
  initialState?: State;
}) {
  return (
    <WagmiProvider config={wagmiConfig} initialState={initialState}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
