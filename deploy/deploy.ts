import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedVaultedFiles = await deploy("VaultedFiles", {
    from: deployer,
    log: true,
  });

  console.log(`VaultedFiles contract: `, deployedVaultedFiles.address);
};
export default func;
func.id = "deploy_vaulted_files"; // id required to prevent reexecution
func.tags = ["VaultedFiles"];
