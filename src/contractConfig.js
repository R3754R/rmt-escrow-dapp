// GANTI dengan alamat kontrak RMTEscrow yang sudah kamu deploy ke Sepolia
export const CONTRACT_ADDRESS = "0xf1c81B2C2d06c58abd1b151Ea87E9DC543c17B0e";

// Sepolia chain id (hex) — dipakai untuk cek/switch network di MetaMask
export const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7"; // 11155111 dalam desimal

export const CONTRACT_ABI = [
  "constructor(address payable _seller, uint256 _timeoutSeconds) payable",
  "function buyer() view returns (address)",
  "function seller() view returns (address)",
  "function itemPrice() view returns (uint256)",
  "function sellerStake() view returns (uint256)",
  "function deadline() view returns (uint256)",
  "function encryptedCredential() view returns (string)",
  "function currentState() view returns (uint8)",
  "function timeLeft() view returns (uint256)",
  "function depositStake() payable",
  "function submitCredential(string _encryptedData)",
  "function confirmDelivery()",
  "function slashSeller()",
  "function refundIfSellerNoShow()",
  "event ContractInitialized(address indexed buyer, address indexed seller, uint256 itemPrice, uint256 sellerStake, uint256 deadline)",
  "event StakeDeposited(address indexed seller, uint256 amount)",
  "event CredentialSubmitted(address indexed seller)",
  "event DeliveryConfirmed(address indexed seller, uint256 totalPaid)",
  "event SellerSlashed(address indexed buyer, uint256 totalRefunded)",
  "event BuyerRefundedNoShow(address indexed buyer, uint256 amountRefunded)",
];

// Label status sesuai urutan enum State di kontrak Solidity
export const STATE_LABELS = [
  "AWAITING_SELLER_STAKE",
  "AWAITING_CREDENTIAL",
  "AWAITING_CONFIRMATION",
  "COMPLETE",
  "SLASHED",
  "CANCELLED",
];
