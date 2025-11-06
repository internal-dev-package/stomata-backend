import { ethers } from "ethers";
import { FARMER_NFT_ABI } from "../abi/FarmerNFT.js";
import { LAND_NFT_ABI } from "../abi/LandNFT.js";
import { PROCESS_ABI } from "../abi/ProcessContract.js";

const { RPC_URL, CHAIN_ID, FARMER_NFT_ADDRESS, LAND_NFT_ADDRESS, PROCESS_CONTRACT_ADDRESS } = process.env;

if (!RPC_URL || !FARMER_NFT_ADDRESS) throw new Error("RPC_URL & FARMER_NFT_ADDRESS wajib di-set");

export const provider = new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID ? Number(CHAIN_ID) : undefined);
export const farmerNftRO  = new ethers.Contract(FARMER_NFT_ADDRESS, FARMER_NFT_ABI, provider);
export const landNftRO    = new ethers.Contract(LAND_NFT_ADDRESS, LAND_NFT_ABI, provider);
export const processRO    = new ethers.Contract(PROCESS_CONTRACT_ADDRESS, PROCESS_ABI, provider);
export const processIF    = new ethers.Interface(PROCESS_ABI);
