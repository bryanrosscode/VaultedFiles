import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

function getCommitment(address: string, ethers: typeof import("ethers")): string {
  const normalized = ethers.getAddress(address);
  return ethers.keccak256(ethers.getBytes(normalized));
}

function xorEncrypt(message: string, addressKey: string, ethers: typeof import("ethers")): Uint8Array {
  const normalizedKey = ethers.getAddress(addressKey);
  const keySeed = ethers.getBytes(ethers.keccak256(ethers.getBytes(normalizedKey)));
  const messageBytes = ethers.getBytes(ethers.toUtf8Bytes(message));

  const encrypted = messageBytes.map((byte, index) => byte ^ keySeed[index % keySeed.length]);
  return Uint8Array.from(encrypted);
}

function xorDecrypt(ciphertext: string, addressKey: string, ethers: typeof import("ethers")): string {
  const cipherBytes = ethers.getBytes(ciphertext);
  const normalizedKey = ethers.getAddress(addressKey);
  const keySeed = ethers.getBytes(ethers.keccak256(ethers.getBytes(normalizedKey)));
  const clearBytes = cipherBytes.map((byte, index) => byte ^ keySeed[index % keySeed.length]);
  return ethers.toUtf8String(clearBytes);
}

async function resolveVaultAddress(taskArguments: TaskArguments, hre: any): Promise<string> {
  if (taskArguments.address) {
    return hre.ethers.getAddress(taskArguments.address);
  }
  try {
    const deployment = await hre.deployments.get("VaultedFiles");
    return deployment.address;
  } catch (error) {
    throw new Error(
      "VaultedFiles deployment not found for this network. Deploy first or provide --address explicitly.",
    );
  }
}

task("task:vault-address", "Prints the VaultedFiles address").setAction(async (_taskArguments: TaskArguments, hre) => {
  const address = await resolveVaultAddress(_taskArguments, hre);
  console.log("VaultedFiles address is " + address);
});

task("task:register-key", "Encrypt and register a new vault key")
  .addOptionalParam("address", "Optionally specify the VaultedFiles contract address")
  .addOptionalParam("key", "Plaintext address to use as the vault key (defaults to a random wallet address)")
  .setAction(async (taskArguments: TaskArguments, hre) => {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const contractAddress = await resolveVaultAddress(taskArguments, hre);
    const signer = (await ethers.getSigners())[0];
    const keyAddress = taskArguments.key ? ethers.getAddress(taskArguments.key) : ethers.Wallet.createRandom().address;
    const commitment = getCommitment(keyAddress, ethers);

    const encryptedKey = await fhevm
      .createEncryptedInput(contractAddress, signer.address)
      .addAddress(keyAddress)
      .encrypt();

    const vault = await ethers.getContractAt("VaultedFiles", contractAddress);

    const tx = await vault
      .connect(signer)
      .registerEncryptedKey(encryptedKey.handles[0], commitment, encryptedKey.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();

    console.log(`Vault key registered for ${signer.address}`);
    console.log(`Key commitment: ${commitment}`);
    console.log(`Plaintext key address (keep this safe): ${keyAddress}`);
  });

task("task:store-message", "Encrypt a message with your vault key and store it on-chain")
  .addParam("message", "UTF-8 message to encrypt")
  .addParam("key", "Plaintext vault key address used for encryption")
  .addOptionalParam("address", "Optionally specify the VaultedFiles contract address")
  .setAction(async (taskArguments: TaskArguments, hre) => {
    const { ethers } = hre;

    const contractAddress = await resolveVaultAddress(taskArguments, hre);
    const signer = (await ethers.getSigners())[0];
    const keyAddress = ethers.getAddress(taskArguments.key);
    const commitment = getCommitment(keyAddress, ethers);
    const ciphertext = xorEncrypt(taskArguments.message, keyAddress, ethers);

    const vault = await ethers.getContractAt("VaultedFiles", contractAddress);
    const tx = await vault.connect(signer).storeEncryptedContent(ciphertext, commitment);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();

    console.log("Encrypted content stored.");
  });

task("task:decrypt-key", "User decrypt the stored encrypted key for a given owner")
  .addOptionalParam("owner", "Owner whose key will be decrypted (defaults to first signer)")
  .addOptionalParam("address", "Optionally specify the VaultedFiles contract address")
  .setAction(async (taskArguments: TaskArguments, hre) => {
    const { ethers, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const contractAddress = await resolveVaultAddress(taskArguments, hre);
    const signer = (await ethers.getSigners())[0];
    const owner = taskArguments.owner ? ethers.getAddress(taskArguments.owner) : signer.address;

    const vault = await ethers.getContractAt("VaultedFiles", contractAddress);
    const [encryptedKey, commitment] = await vault.getEncryptedKey(owner);
    const decryptedKey = await fhevm.userDecryptEaddress(encryptedKey, contractAddress, signer);

    console.log(`Owner: ${owner}`);
    console.log(`Commitment: ${commitment}`);
    console.log(`Decrypted key address: ${decryptedKey}`);
  });

task("task:read-file", "Read stored ciphertext and optionally decrypt it with a provided key")
  .addOptionalParam("owner", "Owner whose data will be read (defaults to first signer)")
  .addOptionalParam("key", "Plaintext vault key address to decrypt the stored content")
  .addOptionalParam("address", "Optionally specify the VaultedFiles contract address")
  .setAction(async (taskArguments: TaskArguments, hre) => {
    const { ethers } = hre;

    const contractAddress = await resolveVaultAddress(taskArguments, hre);
    const signer = (await ethers.getSigners())[0];
    const owner = taskArguments.owner ? ethers.getAddress(taskArguments.owner) : signer.address;

    const vault = await ethers.getContractAt("VaultedFiles", contractAddress);
    const [encryptedContent, keyCommitment, updatedAt] = await vault.getEncryptedContent(owner);

    console.log(`Owner: ${owner}`);
    console.log(`Key commitment: ${keyCommitment}`);
    console.log(`Updated at: ${updatedAt.toString()}`);
    console.log(`Ciphertext (hex): ${ethers.hexlify(encryptedContent)}`);

    if (taskArguments.key) {
      const providedKey = ethers.getAddress(taskArguments.key);
      const expectedCommitment = getCommitment(providedKey, ethers);
      if (expectedCommitment !== keyCommitment) {
        console.warn("Provided key does not match stored commitment; skipping decryption.");
        return;
      }

      const clearText = xorDecrypt(ethers.hexlify(encryptedContent), providedKey, ethers);
      console.log(`Decrypted message: ${clearText}`);
    }
  });
