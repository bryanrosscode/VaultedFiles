import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { VaultedFiles, VaultedFiles__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

const commitmentForKey = (addressKey: string) =>
  ethers.keccak256(ethers.getBytes(ethers.getAddress(addressKey)));

const xorEncrypt = (message: string, addressKey: string) => {
  const keySeed = ethers.getBytes(ethers.keccak256(ethers.getBytes(ethers.getAddress(addressKey))));
  const messageBytes = ethers.getBytes(ethers.toUtf8Bytes(message));
  const encrypted = messageBytes.map((byte, index) => byte ^ keySeed[index % keySeed.length]);
  return Uint8Array.from(encrypted);
};

const xorDecrypt = (ciphertext: string | Uint8Array, addressKey: string) => {
  const cipherBytes = ethers.getBytes(ciphertext);
  const keySeed = ethers.getBytes(ethers.keccak256(ethers.getBytes(ethers.getAddress(addressKey))));
  const clearBytes = cipherBytes.map((byte, index) => byte ^ keySeed[index % keySeed.length]);
  return ethers.toUtf8String(clearBytes);
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("VaultedFiles")) as VaultedFiles__factory;
  const contract = (await factory.deploy()) as VaultedFiles;
  const contractAddress = await contract.getAddress();

  return { contract, contractAddress };
}

describe("VaultedFiles", () => {
  let signers: Signers;
  let contract: VaultedFiles;
  let contractAddress: string;

  before(async () => {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      this.skip();
    }

    ({ contract, contractAddress } = await deployFixture());
  });

  it("registers and decrypts the vault key", async () => {
    const keyWallet = ethers.Wallet.createRandom();
    const commitment = commitmentForKey(keyWallet.address);
    const encryptedInput = await fhevm
      .createEncryptedInput(contractAddress, signers.alice.address)
      .addAddress(keyWallet.address)
      .encrypt();

    const tx = await contract
      .connect(signers.alice)
      .registerEncryptedKey(encryptedInput.handles[0], commitment, encryptedInput.inputProof);
    await tx.wait();

    const [encryptedKey, storedCommitment] = await contract.getEncryptedKey(signers.alice.address);
    expect(storedCommitment).to.equal(commitment);

    const decryptedKey = await fhevm.userDecryptEaddress(encryptedKey, contractAddress, signers.alice);
    expect(ethers.getAddress(decryptedKey)).to.equal(ethers.getAddress(keyWallet.address));
  });

  it("stores encrypted content when commitment matches", async () => {
    const keyWallet = ethers.Wallet.createRandom();
    const commitment = commitmentForKey(keyWallet.address);
    const message = "fhe-protected string";
    const encryptedInput = await fhevm
      .createEncryptedInput(contractAddress, signers.alice.address)
      .addAddress(keyWallet.address)
      .encrypt();

    await contract
      .connect(signers.alice)
      .registerEncryptedKey(encryptedInput.handles[0], commitment, encryptedInput.inputProof);

    const ciphertext = xorEncrypt(message, keyWallet.address);
    const tx = await contract.connect(signers.alice).storeEncryptedContent(ciphertext, commitment);
    await tx.wait();

    const [encryptedContent, keyCommitment] = await contract.getEncryptedContent(signers.alice.address);
    expect(keyCommitment).to.equal(commitment);
    expect(xorDecrypt(encryptedContent, keyWallet.address)).to.equal(message);
  });

  it("rejects storing data without a vault or with wrong commitment", async () => {
    const keyWallet = ethers.Wallet.createRandom();
    const commitment = commitmentForKey(keyWallet.address);
    const wrongCommitment = commitmentForKey(signers.bob.address);

    await expect(
      contract.connect(signers.alice).storeEncryptedContent(ethers.getBytes("0x1234"), commitment),
    ).to.be.revertedWithCustomError(contract, "FileNotInitialized");

    const encryptedInput = await fhevm
      .createEncryptedInput(contractAddress, signers.alice.address)
      .addAddress(keyWallet.address)
      .encrypt();

    await contract
      .connect(signers.alice)
      .registerEncryptedKey(encryptedInput.handles[0], commitment, encryptedInput.inputProof);

    await expect(
      contract.connect(signers.alice).storeEncryptedContent(ethers.getBytes("0xabcd"), wrongCommitment),
    ).to.be.revertedWithCustomError(contract, "CommitmentMismatch");
  });

  it("clears previous ciphertext when rotating keys", async () => {
    const firstKey = ethers.Wallet.createRandom();
    const secondKey = ethers.Wallet.createRandom();
    const firstCommitment = commitmentForKey(firstKey.address);
    const secondCommitment = commitmentForKey(secondKey.address);

    const firstEncryptedKey = await fhevm
      .createEncryptedInput(contractAddress, signers.alice.address)
      .addAddress(firstKey.address)
      .encrypt();

    await contract
      .connect(signers.alice)
      .registerEncryptedKey(firstEncryptedKey.handles[0], firstCommitment, firstEncryptedKey.inputProof);

    const ciphertext = xorEncrypt("first payload", firstKey.address);
    await contract.connect(signers.alice).storeEncryptedContent(ciphertext, firstCommitment);

    const secondEncryptedKey = await fhevm
      .createEncryptedInput(contractAddress, signers.alice.address)
      .addAddress(secondKey.address)
      .encrypt();

    await contract
      .connect(signers.alice)
      .registerEncryptedKey(secondEncryptedKey.handles[0], secondCommitment, secondEncryptedKey.inputProof);

    const [encryptedContent, commitment] = await contract.getEncryptedContent(signers.alice.address);
    expect(encryptedContent).to.equal("0x");
    expect(commitment).to.equal(secondCommitment);
  });
});
