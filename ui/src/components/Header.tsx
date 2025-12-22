import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-container">
        <div className="header-content">
          <div className="header-left">
            <p className="header-label">Vaulted Files</p>
            <h1 className="header-title">Encrypt keys. Lock notes.</h1>
            <p className="header-subtitle">
              Create a random EVM address, encrypt it with Zama FHE, and reuse it as the key for your private strings.
            </p>
          </div>
          <ConnectButton />
        </div>
      </div>
    </header>
  );
}
