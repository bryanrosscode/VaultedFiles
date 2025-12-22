import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'Vaulted Files',
  projectId: '5e1d5b6413c3f8c21b3a6a0e7f02d8c1',
  chains: [sepolia],
  ssr: false,
});
