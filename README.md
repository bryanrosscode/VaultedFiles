# VaultedFiles

VaultedFiles is a Zama FHEVM-based encrypted vault that stores user-encrypted content on-chain while keeping the
plaintext key and plaintext content off-chain. Users generate a random EVM address locally, encrypt that address
with the Zama relayer, and register it as their vault key. They then encrypt any string with the plaintext address
and store the ciphertext on-chain. Decryption is done by first recovering the key via Zama user decryption, then
using it to decrypt the ciphertext locally.

This repository includes:
- A Solidity contract that stores an encrypted key handle, a key commitment, and encrypted payload bytes.
- Hardhat tasks and tests that exercise the encrypted-key flow and content storage.
- A React + Vite frontend that uses viem for reads and ethers for writes, plus the Zama relayer SDK for FHE flows.

## Project goals

- Let users store encrypted content on-chain without exposing the encryption key or plaintext.
- Use Zama FHE handles for on-chain key custody and user-authorized decryption.
- Keep encryption and decryption fully client-side after the key is recovered.
- Provide a complete end-to-end flow with contract, tasks, tests, and a working UI.

## The problem this solves

On-chain storage is public by default. If users store plaintext messages or keys on chain, anyone can read them.
VaultedFiles uses FHE to keep the encryption key encrypted on-chain and only allows the user to decrypt it via
an EIP-712 authorization. The message payload itself never appears in plaintext anywhere on-chain; it is stored
as ciphertext bytes. This gives users:

- On-chain availability of encrypted data without plaintext exposure.
- User-owned control over decryption authorization and key usage.
- A clear separation between key custody (encrypted on-chain) and data confidentiality (encrypted off-chain).

## Advantages

- Encrypted key storage: the vault key is stored as an FHE handle, never as plaintext.
- User-controlled decryption: only the key owner can authorize decryption via the relayer flow.
- Minimal on-chain storage: a single encrypted key handle, commitment, and ciphertext bytes per user.
- Client-side privacy: messages are encrypted and decrypted locally; on-chain data stays ciphertext.
- Clear integrity checks: commitment matching ensures the correct key is used for ciphertext storage.
- Key rotation support: registering a new key resets content and updates commitments.

## How it works (end-to-end flow)

1. Generate a random EVM address locally. This address becomes the vault key.
2. Compute the key commitment as keccak256(normalizedAddress).
3. Encrypt the address with the Zama relayer SDK to produce an FHE handle and proof.
4. Call `registerEncryptedKey` with the encrypted handle, commitment, and proof.
5. Encrypt a message locally using the plaintext address as the symmetric key seed.
6. Call `storeEncryptedContent` with the ciphertext and the same commitment.
7. To decrypt, request user decryption of the stored key handle via the relayer.
8. Use the recovered plaintext address to decrypt the ciphertext locally.

## Architecture overview

- Smart contract: stores encrypted key handle, ciphertext, commitment, and timestamps.
- Relayer: encrypts and decrypts the vault key (address) using Zama FHE handles.
- Client encryption: derives a key seed from the address and encrypts content locally.
- UI: orchestrates key generation, key registration, encryption, storage, and decryption.

## Smart contract: `VaultedFiles`

Core data stored per user:
- `encryptedKey`: FHE `eaddress` handle of the plaintext key address.
- `keyCommitment`: keccak256 commitment of the plaintext address.
- `encryptedContent`: arbitrary ciphertext bytes stored as-is.
- `updatedAt`: last update timestamp for key registration or content storage.
- `initialized`: flag indicating the vault has been initialized.

Core functions:
- `registerEncryptedKey(externalEaddress encryptedKey, bytes32 keyCommitment, bytes inputProof)`
  - Validates a non-zero commitment.
  - Converts the external handle to an FHE handle.
  - Stores the encrypted key, updates the commitment, clears previous ciphertext.
  - Emits `FileInitialized` or `FileKeyRotated`.
- `storeEncryptedContent(bytes encryptedContent, bytes32 keyCommitment)`
  - Requires an initialized vault.
  - Enforces commitment matching.
  - Stores ciphertext and emits `FileContentStored`.
- `getEncryptedKey(address owner)`
  - Returns encrypted key handle, commitment, and timestamp.
- `getEncryptedContent(address owner)`
  - Returns encrypted content, commitment, and timestamp.
- `hasVault(address owner)`
  - Returns whether the vault is initialized.

Events:
- `FileInitialized(owner, keyCommitment)`
- `FileKeyRotated(owner, newCommitment)`
- `FileContentStored(owner, timestamp)`

Errors:
- `MissingCommitment`
- `FileNotInitialized`
- `CommitmentMismatch`
- `ZamaProtocolUnsupported`

## Cryptography model

- The vault key is a random EVM address generated locally.
- The key commitment is `keccak256` of the normalized address.
- Messages are encrypted using XOR with a keccak-derived key seed from the address.
- The ciphertext is stored on-chain; decryption is done locally.

Important notes:
- The XOR-based content encryption is intentionally simple to show the flow.
- For production use, replace it with a stronger authenticated encryption scheme.
- Losing the plaintext key means ciphertext cannot be recovered.

## Frontend (React + Vite)

Key features:
- Wallet connection with RainbowKit and wagmi.
- viem read calls for status, key, and content queries.
- ethers write calls for transactions and signing typed data.
- Zama relayer SDK for encrypting and decrypting key handles.
- No local storage usage; the key stays in memory unless the user copies it.

Configuration:
- Update `CONTRACT_ADDRESS` in `ui/src/config/contracts.ts` after deployment.
- Copy the contract ABI from `deployments/sepolia.json` into `ui/src/config/contracts.ts`.
- The UI intentionally avoids environment variables; contract config is stored in code.

## CLI tasks (Hardhat)

Available tasks:
- `npx hardhat task:vault-address --network <network>`
- `npx hardhat task:register-key --network <network> [--address <contract>] [--key <address>]`
- `npx hardhat task:store-message --network <network> --message "..." --key <address> [--address <contract>]`
- `npx hardhat task:decrypt-key --network <network> [--owner <address>] [--address <contract>]`
- `npx hardhat task:read-file --network <network> [--owner <address>] [--key <address>] [--address <contract>]`

What they do:
- Register a new encrypted key with the relayer SDK.
- Store ciphertext derived from the plaintext key.
- Decrypt the stored key using the relayer authorization flow.
- Read and optionally decrypt stored ciphertext locally.

## Repository structure

- `contracts/` Smart contract source.
- `deploy/` Hardhat deploy script.
- `deployments/` Deployment outputs (ABI + addresses).
- `tasks/` Hardhat custom tasks.
- `test/` Contract tests.
- `ui/` React + Vite frontend.
- `docs/` Zama integration notes.

## Tech stack

Smart contracts and tooling:
- Solidity 0.8.27
- Hardhat + hardhat-deploy
- Zama FHEVM Solidity library and Hardhat plugin
- TypeScript + typechain

Frontend:
- React 19 + Vite
- wagmi + RainbowKit
- viem (read-only contract calls)
- ethers (write calls and signing)
- Zama relayer SDK

## Requirements

- Node.js 20+
- npm 7+

## Setup and usage

Install dependencies:

```bash
npm install
cd ui
npm install
```

Set environment variables for the backend (smart contracts):

- `PRIVATE_KEY`: deployer private key for Sepolia
- `INFURA_API_KEY`: Infura project ID
- `ETHERSCAN_API_KEY`: optional, used for verification

Example:

```bash
export PRIVATE_KEY="..."
export INFURA_API_KEY="..."
export ETHERSCAN_API_KEY="..."
```

Compile and test:

```bash
npm run compile
npm run test
```

Start a local FHEVM-ready node and deploy locally:

```bash
npm run chain
npm run deploy:localhost
```

Deploy to Sepolia:

```bash
npm run deploy:sepolia
```

Verify on Sepolia (optional):

```bash
npm run verify:sepolia -- <DEPLOYED_ADDRESS>
```

Run the frontend:

```bash
cd ui
npm run dev
```

After deploying to Sepolia:
- Copy the deployed address into `ui/src/config/contracts.ts`.
- Copy the ABI from `deployments/sepolia.json` into `ui/src/config/contracts.ts`.
- Connect a wallet on Sepolia and walk through key generation and storage.

## Testing

Contract tests cover:
- Registering and decrypting vault keys.
- Storing and decrypting ciphertext with matching commitments.
- Reverting on missing vault initialization or wrong commitments.
- Key rotation and ciphertext reset behavior.

Run tests:

```bash
npm run test
```

## Operational notes

- The contract uses FHE handles and Zama protocol configuration for secure key custody.
- The plaintext key address is never stored on-chain; keep it safe.
- Registering a new key resets the stored ciphertext to prevent mismatched keys.
- Decryption requires an EIP-712 typed data signature from the user.
- The UI keeps keys in memory only; reloads will require regeneration or re-decryption.

## Limitations

- The XOR encryption scheme is not meant for production confidentiality.
- Only one encrypted record is stored per owner address.
- The contract stores ciphertext bytes without validation of format or size.
- Key recovery relies on the user and the relayer flow; lost keys cannot be recovered.

## Future roadmap

- Replace the XOR scheme with authenticated encryption (AES-GCM or XChaCha20-Poly1305).
- Add multi-file support with per-file metadata and per-file commitments.
- Add content size limits, metadata hashing, and integrity proofs.
- Enable key rotation with optional content migration or re-encryption workflows.
- Add UI flows for exporting and importing keys securely.
- Provide a batch storage API for multiple records per user.
- Add monitoring and audit logs for on-chain events.
- Improve UX around relayer loading state and permission requests.

## License

BSD-3-Clause-Clear. See `LICENSE`.
