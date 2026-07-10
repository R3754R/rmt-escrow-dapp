// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract RMTEscrow {
    address payable public buyer;
    address payable public seller;

    uint public itemPrice;
    uint public sellerStake;
    uint public deadline; // batas waktu (timestamp) penjual harus setor stake

    string public encryptedCredential; // Ciphertext AES-RSA disimpan di sini

    enum State { AWAITING_SELLER_STAKE, AWAITING_CREDENTIAL, AWAITING_CONFIRMATION, COMPLETE, SLASHED, CANCELLED }
    State public currentState;

    // ===== EVENTS =====
    event ContractInitialized(address indexed buyer, address indexed seller, uint itemPrice, uint sellerStake, uint deadline);
    event StakeDeposited(address indexed seller, uint amount);
    event CredentialSubmitted(address indexed seller);
    event DeliveryConfirmed(address indexed seller, uint totalPaid);
    event SellerSlashed(address indexed buyer, uint totalRefunded);
    event BuyerRefundedNoShow(address indexed buyer, uint amountRefunded);

    // ===== MODIFIERS =====
    modifier onlyBuyer() {
        require(msg.sender == buyer, "Cuma pembeli yang bisa eksekusi ini");
        _;
    }

    modifier onlySeller() {
        require(msg.sender == seller, "Cuma penjual yang bisa eksekusi ini");
        _;
    }

    modifier inState(State _state) {
        require(currentState == _state, "Status transaksi belum sesuai");
        _;
    }

    // 1. Inisialisasi Kontrak (Pembeli bikin room transaksi)
    /// @param _seller Alamat wallet penjual
    /// @param _timeoutSeconds Batas waktu (detik) bagi penjual untuk menyetor stake sebelum pembeli bisa membatalkan
    constructor(address payable _seller, uint _timeoutSeconds) payable {
        require(_seller != address(0), "Alamat penjual tidak valid");
        require(_seller != msg.sender, "Penjual tidak boleh sama dengan pembeli");
        require(msg.value > 0, "Harga item harus lebih dari 0");
        require(_timeoutSeconds > 0, "Timeout harus lebih dari 0");

        buyer = payable(msg.sender);
        seller = _seller;
        itemPrice = msg.value; // Pembeli langsung nitip duit (escrow) saat deploy
        sellerStake = msg.value / 2; // Penjual wajib deposit jaminan sebesar 50% harga item
        deadline = block.timestamp + _timeoutSeconds;
        currentState = State.AWAITING_SELLER_STAKE;

        emit ContractInitialized(buyer, seller, itemPrice, sellerStake, deadline);
    }

    // 2. Penjual ngunci dana jaminan (Staking) biar gak berani nipu
    function depositStake() external payable onlySeller inState(State.AWAITING_SELLER_STAKE) {
        require(block.timestamp <= deadline, "Batas waktu staking sudah lewat");
        require(msg.value == sellerStake, "Nominal jaminan (stake) tidak sesuai");

        currentState = State.AWAITING_CREDENTIAL;

        emit StakeDeposited(seller, msg.value);
    }

    // 3. Penjual ngirim kredensial game yang UDAH DIENKRIPSI dari Frontend
    function submitCredential(string memory _encryptedData) external onlySeller inState(State.AWAITING_CREDENTIAL) {
        require(bytes(_encryptedData).length > 0, "Data kredensial tidak boleh kosong");

        encryptedCredential = _encryptedData;
        currentState = State.AWAITING_CONFIRMATION;

        emit CredentialSubmitted(seller);
    }

    // 4. Pembeli ngecek item. Kalau valid, duit cair ke penjual + jaminan penjual dibalikin.
    function confirmDelivery() external onlyBuyer inState(State.AWAITING_CONFIRMATION) {
        currentState = State.COMPLETE;

        uint payout = itemPrice + sellerStake;
        (bool success, ) = seller.call{value: payout}("");
        require(success, "Transfer ke penjual gagal");

        emit DeliveryConfirmed(seller, payout);
    }

    // 5. SLASHING (Hukuman). Kalau penjual ngasih password palsu/kosong.
    function slashSeller() external onlyBuyer inState(State.AWAITING_CONFIRMATION) {
        currentState = State.SLASHED;

        uint refund = itemPrice + sellerStake;
        (bool success, ) = buyer.call{value: refund}("");
        require(success, "Transfer ke pembeli gagal");

        emit SellerSlashed(buyer, refund);
    }

    // 6. Pembeli bisa tarik dana kalau penjual tidak pernah staking sampai deadline lewat
    function refundIfSellerNoShow() external onlyBuyer inState(State.AWAITING_SELLER_STAKE) {
        require(block.timestamp > deadline, "Belum lewat batas waktu, penjual masih punya kesempatan");

        currentState = State.CANCELLED;

        (bool success, ) = buyer.call{value: itemPrice}("");
        require(success, "Refund ke pembeli gagal");

        emit BuyerRefundedNoShow(buyer, itemPrice);
    }

    // Getter tambahan untuk memudahkan frontend membaca sisa waktu
    function timeLeft() external view returns (uint) {
        if (block.timestamp >= deadline) {
            return 0;
        }
        return deadline - block.timestamp;
    }
}