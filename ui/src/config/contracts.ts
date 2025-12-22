export const CONTRACT_ADDRESS = '0xb0bC399F131c89637b61a1868B679a29Df5Df863';

export const CONTRACT_ABI = [
  {
    "inputs": [],
    "name": "CommitmentMismatch",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "FileNotInitialized",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "MissingCommitment",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "ZamaProtocolUnsupported",
    "type": "error"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "owner",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "timestamp",
        "type": "uint256"
      }
    ],
    "name": "FileContentStored",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "owner",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "keyCommitment",
        "type": "bytes32"
      }
    ],
    "name": "FileInitialized",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "owner",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "newCommitment",
        "type": "bytes32"
      }
    ],
    "name": "FileKeyRotated",
    "type": "event"
  },
  {
    "inputs": [],
    "name": "confidentialProtocolId",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "owner",
        "type": "address"
      }
    ],
    "name": "getEncryptedContent",
    "outputs": [
      {
        "internalType": "bytes",
        "name": "encryptedContent",
        "type": "bytes"
      },
      {
        "internalType": "bytes32",
        "name": "keyCommitment",
        "type": "bytes32"
      },
      {
        "internalType": "uint256",
        "name": "updatedAt",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "owner",
        "type": "address"
      }
    ],
    "name": "getEncryptedKey",
    "outputs": [
      {
        "internalType": "eaddress",
        "name": "encryptedKey",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "keyCommitment",
        "type": "bytes32"
      },
      {
        "internalType": "uint256",
        "name": "updatedAt",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "owner",
        "type": "address"
      }
    ],
    "name": "hasVault",
    "outputs": [
      {
        "internalType": "bool",
        "name": "",
        "type": "bool"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "externalEaddress",
        "name": "encryptedKey",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "keyCommitment",
        "type": "bytes32"
      },
      {
        "internalType": "bytes",
        "name": "inputProof",
        "type": "bytes"
      }
    ],
    "name": "registerEncryptedKey",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes",
        "name": "encryptedContent",
        "type": "bytes"
      },
      {
        "internalType": "bytes32",
        "name": "keyCommitment",
        "type": "bytes32"
      }
    ],
    "name": "storeEncryptedContent",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
] as const;
