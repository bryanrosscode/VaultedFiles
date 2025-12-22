import { useMemo, useState } from 'react';
import { Contract, Wallet } from 'ethers';
import { useAccount, useReadContract } from 'wagmi';
import { Header } from './Header';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { commitmentForKey, decryptMessage, encryptMessage, normalizeAddress, summarizeHex } from '../utils/crypto';
import '../styles/VaultApp.css';

type VaultKey = {
  address: string;
  privateKey?: string;
  commitment: string;
};

const formatTimestamp = (value?: bigint) => {
  if (!value) return '';
  const millis = Number(value) * 1000;
  if (Number.isNaN(millis)) return '';
  return new Date(millis).toLocaleString();
};

export function VaultApp() {
  const { address } = useAccount();
  const { instance, isLoading: zamaLoading } = useZamaInstance();
  const signerPromise = useEthersSigner();

  const [localKey, setLocalKey] = useState<VaultKey | null>(null);
  const [decryptedKey, setDecryptedKey] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [decryptedContent, setDecryptedContent] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDecryptingKey, setIsDecryptingKey] = useState(false);

  const contractReady = true;

  const { data: hasVaultData, refetch: refetchVaultFlag } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'hasVault',
    args: address ? [address] : undefined,
    query: { enabled: !!address && contractReady },
  });

  const hasVault = Boolean(hasVaultData);

  const { data: keyData, refetch: refetchKey } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getEncryptedKey',
    args: address ? [address] : undefined,
    query: { enabled: !!address && !!hasVault && contractReady },
  });

  const { data: contentData, refetch: refetchContent } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getEncryptedContent',
    args: address ? [address] : undefined,
    query: { enabled: !!address && !!hasVault && contractReady },
  });

  const storedCommitment = keyData ? (keyData[1] as string) : '';
  const storedCiphertext = contentData ? (contentData[0] as string) : '0x';
  const lastUpdated = contentData ? (contentData[2] as bigint) : keyData ? (keyData[2] as bigint) : undefined;

  const resolvedKeyAddress = useMemo(() => {
    if (localKey?.address) return normalizeAddress(localKey.address);
    if (decryptedKey) return normalizeAddress(decryptedKey);
    return null;
  }, [localKey, decryptedKey]);

  const resolvedCommitment = resolvedKeyAddress ? commitmentForKey(resolvedKeyAddress) : '';
  const commitmentMatches = storedCommitment && resolvedCommitment
    ? storedCommitment.toLowerCase() === resolvedCommitment.toLowerCase()
    : false;

  const generateKey = () => {
    const wallet = Wallet.createRandom();
    const commitment = commitmentForKey(wallet.address);
    setLocalKey({
      address: wallet.address,
      privateKey: wallet.privateKey,
      commitment,
    });
    setDecryptedKey(null);
    setStatus('New vault key generated locally. Keep the private key safe.');
  };

  const registerKey = async () => {
    if (!instance || !address) {
      setStatus('Connect wallet and wait for the relayer to load.');
      return;
    }
    if (!contractReady) {
      setStatus('Deploy VaultedFiles to Sepolia and update CONTRACT_ADDRESS.');
      return;
    }
    if (!localKey) {
      setStatus('Generate a vault key before registering.');
      return;
    }
    const signer = await signerPromise;
    if (!signer) {
      setStatus('No signer available. Connect your wallet again.');
      return;
    }

    setIsRegistering(true);
    setStatus('');
    try {
      const input = instance.createEncryptedInput(CONTRACT_ADDRESS, address);
      input.addAddress(localKey.address);
      const encryptedKey = await input.encrypt();

      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.registerEncryptedKey(
        encryptedKey.handles[0],
        localKey.commitment,
        encryptedKey.inputProof
      );
      await tx.wait();

      setStatus('Vault key stored on-chain.');
      setDecryptedKey(localKey.address);
      refetchVaultFlag?.();
      refetchKey?.();
      refetchContent?.();
    } catch (error) {
      console.error(error);
      setStatus('Failed to register the encrypted key.');
    } finally {
      setIsRegistering(false);
    }
  };

  const decryptStoredKey = async () => {
    if (!instance || !address || !keyData) {
      setStatus('No encrypted key found to decrypt.');
      return;
    }
    if (!contractReady) {
      setStatus('Deploy VaultedFiles to Sepolia and update CONTRACT_ADDRESS.');
      return;
    }

    const signer = await signerPromise;
    if (!signer) {
      setStatus('No signer available for decryption.');
      return;
    }

    setIsDecryptingKey(true);
    setStatus('');
    try {
      const keypair = instance.generateKeypair();
      const handleContractPairs = [
        { handle: keyData[0] as string, contractAddress: CONTRACT_ADDRESS }
      ];
      const startTimestamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '7';
      const contractAddresses = [CONTRACT_ADDRESS];

      const eip712 = instance.createEIP712(
        keypair.publicKey,
        contractAddresses,
        startTimestamp,
        durationDays
      );

      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message
      );

      const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimestamp,
        durationDays
      );

      const plainKey = result[keyData[0] as string];
      setDecryptedKey(plainKey);
      setStatus('Decrypted vault key ready for use.');
    } catch (error) {
      console.error(error);
      setStatus('Failed to decrypt stored key.');
    } finally {
      setIsDecryptingKey(false);
    }
  };

  const saveMessage = async () => {
    if (!resolvedKeyAddress) {
      setStatus('Generate or decrypt a vault key first.');
      return;
    }
    if (!message.trim()) {
      setStatus('Write a message to encrypt.');
      return;
    }
    if (!hasVault || !storedCommitment) {
      setStatus('Register your encrypted key before saving content.');
      return;
    }
    if (!contractReady) {
      setStatus('Deploy VaultedFiles to Sepolia and update CONTRACT_ADDRESS.');
      return;
    }
    if (storedCommitment.toLowerCase() !== commitmentForKey(resolvedKeyAddress).toLowerCase()) {
      setStatus('The active key does not match the stored commitment.');
      return;
    }

    const signer = await signerPromise;
    if (!signer) {
      setStatus('No signer available.');
      return;
    }

    setIsSaving(true);
    setStatus('');
    try {
      const ciphertext = encryptMessage(message, resolvedKeyAddress);
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.storeEncryptedContent(ciphertext, storedCommitment);
      await tx.wait();

      setStatus('Encrypted message saved.');
      setMessage('');
      setDecryptedContent(null);
      refetchContent?.();
    } catch (error) {
      console.error(error);
      setStatus('Failed to store encrypted content.');
    } finally {
      setIsSaving(false);
    }
  };

  const decryptContent = () => {
    if (!resolvedKeyAddress) {
      setStatus('Unlock or generate a vault key first.');
      return;
    }
    if (!storedCiphertext || storedCiphertext === '0x') {
      setStatus('No ciphertext stored for this account.');
      return;
    }
    if (!storedCommitment) {
      setStatus('Missing commitment for stored content.');
      return;
    }
    if (!contractReady) {
      setStatus('Deploy VaultedFiles to Sepolia and update CONTRACT_ADDRESS.');
      return;
    }
    if (storedCommitment.toLowerCase() !== commitmentForKey(resolvedKeyAddress).toLowerCase()) {
      setStatus('Active key does not match the stored commitment.');
      return;
    }

    const plain = decryptMessage(storedCiphertext, resolvedKeyAddress);
    setDecryptedContent(plain);
    setStatus('Content decrypted locally.');
  };

  const hasKeyAvailable = Boolean(resolvedKeyAddress) && contractReady;

  return (
    <div className="vault-app">
      <Header />

      <main className="vault-body">
        <section className="hero">
          <div>
            <p className="eyebrow">Encrypted storage with Zama FHE</p>
            <h2>Generate a random vault key, encrypt it with the relayer, and lock your strings with it.</h2>
            <p className="muted">
              Keys are encrypted on-chain using Zama inputs; your messages are symmetrically encrypted with that key and stored as ciphertext.
              Decrypting requires recovering the vault key first, then reusing it to unlock the bytes.
            </p>
          </div>
          <div className="status-tile">
            <p className="status-label">Connection</p>
            <p className="status-value">
              {address ? `Wallet: ${summarizeHex(address)}` : 'Connect a wallet'}
            </p>
            <p className="status-label">Vault</p>
            <p className="status-value">
              {hasVault ? 'Initialized' : 'Not set'}
            </p>
            <p className="status-label">Contract</p>
            <p className="status-value">
              {contractReady ? summarizeHex(CONTRACT_ADDRESS) : 'Deploy to Sepolia'}
            </p>
            {lastUpdated ? (
              <p className="status-hint">Updated: {formatTimestamp(lastUpdated)}</p>
            ) : null}
          </div>
        </section>

        <section className="grid two-columns">
          <div className="card">
            <div className="card-header">
              <h3>Key tools</h3>
              <span className="pill">
                {contractReady ? (zamaLoading ? 'Loading relayer...' : 'Relayer ready') : 'Deploy contract'}
              </span>
            </div>

            <div className="field-row">
              <div>
                <p className="label">Active vault key</p>
                <p className="value">
                  {resolvedKeyAddress ? summarizeHex(resolvedKeyAddress) : 'None'}
                </p>
              </div>
              <button className="ghost" onClick={generateKey}>
                Generate key
              </button>
            </div>

            {localKey?.privateKey ? (
              <div className="key-box">
                <p className="label">Private key (never stored)</p>
                <code className="mono">{localKey.privateKey}</code>
              </div>
            ) : null}

            <div className="field-row">
              <div>
                <p className="label">Commitment</p>
                <p className="value">
                  {resolvedCommitment ? summarizeHex(resolvedCommitment, 8) : 'Not computed'}
                </p>
              </div>
              <div className="actions">
                <button
                  className="primary"
                  onClick={registerKey}
                  disabled={isRegistering || !localKey || zamaLoading || !contractReady}
                >
                  {isRegistering ? 'Registering...' : 'Encrypt & store key'}
                </button>
                <button
                  className="secondary"
                  onClick={decryptStoredKey}
                  disabled={isDecryptingKey || !hasVault || !contractReady}
                >
                  {isDecryptingKey ? 'Decrypting...' : 'Decrypt stored key'}
                </button>
              </div>
            </div>

            <div className="info-grid">
              <div>
                <p className="label">Stored commitment</p>
                <p className="value">{storedCommitment ? summarizeHex(storedCommitment, 8) : 'None'}</p>
              </div>
              <div>
                <p className="label">Matching status</p>
                <p className={`value ${commitmentMatches ? 'positive' : 'warning'}`}>
                  {storedCommitment ? (commitmentMatches ? 'Aligned' : 'Key mismatch') : 'No on-chain key'}
                </p>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3>Secure content</h3>
              <span className="pill">{hasKeyAvailable ? 'Key ready' : 'No key'}</span>
            </div>

            <label className="label">Message to encrypt</label>
            <textarea
              className="text-area"
              placeholder="Write something meaningful to lock with your vault key..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
            />

            <div className="actions">
              <button
                className="primary"
                onClick={saveMessage}
                disabled={isSaving || !hasKeyAvailable || !message.trim() || !contractReady}
              >
                {isSaving ? 'Saving...' : 'Encrypt & store'}
              </button>
              <button
                className="secondary"
                onClick={decryptContent}
                disabled={!hasKeyAvailable || storedCiphertext === '0x' || !contractReady}
              >
                Decrypt stored content
              </button>
            </div>

            <div className="cipher-box">
              <p className="label">Stored ciphertext</p>
              <p className="value mono">
                {storedCiphertext && storedCiphertext !== '0x'
                  ? summarizeHex(storedCiphertext, 10)
                  : 'No ciphertext saved yet'}
              </p>
              {decryptedContent ? (
                <div className="decrypted">
                  <p className="label">Decrypted message</p>
                  <p className="value">{decryptedContent}</p>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {status ? (
          <div className="status-bar">
            <p>{status}</p>
          </div>
        ) : null}
      </main>
    </div>
  );
}
