export const PROCESS_ABI = [
  // view
  { "inputs":[{"internalType":"uint256","name":"landTokenId","type":"uint256"}],
    "name":"getFarmerOfLand",
    "outputs":[{"internalType":"uint256","name":"farmerTokenId","type":"uint256"}],
    "stateMutability":"view","type":"function" },

  // write
  { "inputs":[{"internalType":"uint256","name":"farmerTokenId","type":"uint256"},{"internalType":"uint256","name":"landTokenId","type":"uint256"}],
    "name":"registerFarmerAndAssignLand","outputs":[],"stateMutability":"nonpayable","type":"function" },

  { "inputs":[{"internalType":"uint256","name":"newFarmerTokenId","type":"uint256"},{"internalType":"uint256","name":"landTokenId","type":"uint256"}],
    "name":"reassignLandToFarmer","outputs":[],"stateMutability":"nonpayable","type":"function" },

  { "inputs":[{"internalType":"uint256","name":"landTokenId","type":"uint256"}],
    "name":"unassign","outputs":[],"stateMutability":"nonpayable","type":"function" }
];
