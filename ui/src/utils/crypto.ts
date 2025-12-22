import { ethers } from 'ethers';

export const normalizeAddress = (address: string) => ethers.getAddress(address);

export const commitmentForKey = (address: string) =>
  ethers.keccak256(ethers.getBytes(normalizeAddress(address)));

export const encryptMessage = (message: string, addressKey: string) => {
  const keySeed = ethers.getBytes(ethers.keccak256(ethers.getBytes(normalizeAddress(addressKey))));
  const messageBytes = ethers.getBytes(ethers.toUtf8Bytes(message));
  const encrypted = messageBytes.map((byte, index) => byte ^ keySeed[index % keySeed.length]);
  return Uint8Array.from(encrypted);
};

export const decryptMessage = (ciphertext: string | Uint8Array, addressKey: string) => {
  const cipherBytes = ethers.getBytes(ciphertext);
  const keySeed = ethers.getBytes(ethers.keccak256(ethers.getBytes(normalizeAddress(addressKey))));
  const clearBytes = cipherBytes.map((byte, index) => byte ^ keySeed[index % keySeed.length]);
  return ethers.toUtf8String(clearBytes);
};

export const summarizeHex = (value: string, visible = 6) => {
  if (!value) return '';
  const normalized = value.startsWith('0x') ? value.slice(2) : value;
  return `${normalized.slice(0, visible)}...${normalized.slice(-visible)}`;
};
