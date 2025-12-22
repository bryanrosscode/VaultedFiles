// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, eaddress, externalEaddress} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title VaultedFiles
/// @notice Stores encrypted keys and user-encrypted file contents using Zama FHE handles.
/// @dev The plaintext key (an EVM address) is never stored on-chain. Users encrypt it with the
///      relayer SDK and keep the raw address client-side for symmetric encryption of their content.
contract VaultedFiles is ZamaEthereumConfig {
    struct FileRecord {
        eaddress encryptedKey;
        bytes encryptedContent;
        bytes32 keyCommitment;
        uint256 updatedAt;
        bool initialized;
    }

    mapping(address => FileRecord) private records;

    event FileInitialized(address indexed owner, bytes32 keyCommitment);
    event FileContentStored(address indexed owner, uint256 timestamp);
    event FileKeyRotated(address indexed owner, bytes32 newCommitment);

    error MissingCommitment();
    error FileNotInitialized();
    error CommitmentMismatch();

    /// @notice Store or rotate the encrypted key used to protect a user's vault content.
    /// @param encryptedKey Encrypted EVM address generated with the relayer SDK.
    /// @param keyCommitment Keccak256 commitment of the plaintext address (used for integrity checks).
    /// @param inputProof Zama relayer proof for the encrypted key handles.
    function registerEncryptedKey(
        externalEaddress encryptedKey,
        bytes32 keyCommitment,
        bytes calldata inputProof
    ) external {
        if (keyCommitment == bytes32(0)) {
            revert MissingCommitment();
        }

        eaddress validatedKey = FHE.fromExternal(encryptedKey, inputProof);
        FileRecord storage record = records[msg.sender];
        bool alreadyInitialized = record.initialized;

        record.encryptedKey = validatedKey;
        record.keyCommitment = keyCommitment;
        record.encryptedContent = "";
        record.updatedAt = block.timestamp;
        record.initialized = true;

        FHE.allowThis(validatedKey);
        FHE.allow(validatedKey, msg.sender);

        if (alreadyInitialized) {
            emit FileKeyRotated(msg.sender, keyCommitment);
        } else {
            emit FileInitialized(msg.sender, keyCommitment);
        }
    }

    /// @notice Save encrypted content that was symmetrically encrypted off-chain with the registered key.
    /// @param encryptedContent Ciphertext bytes produced with the plaintext key.
    /// @param keyCommitment Commitment of the plaintext key used for this content.
    function storeEncryptedContent(bytes calldata encryptedContent, bytes32 keyCommitment) external {
        FileRecord storage record = records[msg.sender];
        if (!record.initialized) {
            revert FileNotInitialized();
        }
        if (record.keyCommitment != keyCommitment) {
            revert CommitmentMismatch();
        }

        record.encryptedContent = encryptedContent;
        record.updatedAt = block.timestamp;

        emit FileContentStored(msg.sender, record.updatedAt);
    }

    /// @notice Returns whether a user already initialized their vault.
    /// @param owner The owner of the vault.
    function hasVault(address owner) external view returns (bool) {
        return records[owner].initialized;
    }

    /// @notice Get the encrypted key and commitment for a user.
    /// @param owner The owner of the vault.
    /// @return encryptedKey The stored encrypted key handle.
    /// @return keyCommitment Commitment of the plaintext key.
    /// @return updatedAt Timestamp of the last key registration.
    function getEncryptedKey(
        address owner
    ) external view returns (eaddress encryptedKey, bytes32 keyCommitment, uint256 updatedAt) {
        FileRecord storage record = records[owner];
        if (!record.initialized) {
            revert FileNotInitialized();
        }

        return (record.encryptedKey, record.keyCommitment, record.updatedAt);
    }

    /// @notice Get the encrypted content bytes for a user.
    /// @param owner The owner of the vault.
    /// @return encryptedContent Bytes encrypted off-chain with the plaintext key.
    /// @return keyCommitment Commitment of the plaintext key used for integrity checks.
    /// @return updatedAt Timestamp of the last update.
    function getEncryptedContent(
        address owner
    ) external view returns (bytes memory encryptedContent, bytes32 keyCommitment, uint256 updatedAt) {
        FileRecord storage record = records[owner];
        if (!record.initialized) {
            revert FileNotInitialized();
        }

        return (record.encryptedContent, record.keyCommitment, record.updatedAt);
    }
}
