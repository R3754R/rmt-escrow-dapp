import React, { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import {
  CONTRACT_ADDRESS,
  CONTRACT_ABI,
  SEPOLIA_CHAIN_ID_HEX,
  STATE_LABELS,
} from "./contractConfig";
import { generateRSAKeyPair, hybridEncrypt, hybridDecrypt, benchmark } from "./crypto";

function shortAddr(addr) {
  if (!addr) return "-";
  return addr.slice(0, 6) + "..." + addr.slice(-4);
}

function formatCountdown(seconds) {
  if (seconds <= 0) return "Waktu habis";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${h}j ${m}m ${s}d`;
}

export default function App() {
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState(null);
  const [contract, setContract] = useState(null);
  const [wrongNetwork, setWrongNetwork] = useState(false);

  const [chainInfo, setChainInfo] = useState({
    buyer: null,
    seller: null,
    itemPrice: null,
    sellerStake: null,
    currentState: null,
    timeLeftSec: null,
    encryptedCredential: "",
  });

  const [rsaKeys, setRsaKeys] = useState(null); // {publicKeyPem, privateKeyPem} - milik pembeli, disimpan di memori saja
  const [pastedPublicKey, setPastedPublicKey] = useState(""); // dipakai penjual, ditempel dari pembeli
  const [plaintextCredential, setPlaintextCredential] = useState("");
  const [pastedPrivateKey, setPastedPrivateKey] = useState(""); // dipakai pembeli untuk dekripsi
  const [decryptedResult, setDecryptedResult] = useState("");
  const [benchmarkMs, setBenchmarkMs] = useState(null);
  const [txStatus, setTxStatus] = useState("");
  const [error, setError] = useState("");

  const connectWallet = async () => {
    setError("");
    if (!window.ethereum) {
      setError("MetaMask tidak terdeteksi. Install ekstensi MetaMask dulu.");
      return;
    }
    try {
      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      await browserProvider.send("eth_requestAccounts", []);
      const network = await browserProvider.getNetwork();

      if (network.chainId.toString(16) !== SEPOLIA_CHAIN_ID_HEX.replace("0x", "")) {
        setWrongNetwork(true);
      } else {
        setWrongNetwork(false);
      }

      const s = await browserProvider.getSigner();
      const addr = await s.getAddress();
      const c = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, s);

      setProvider(browserProvider);
      setSigner(s);
      setAccount(addr);
      setContract(c);
    } catch (err) {
      setError("Gagal connect wallet: " + err.message);
    }
  };

  const switchToSepolia = async () => {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
      });
      setWrongNetwork(false);
    } catch (err) {
      setError("Gagal ganti network: " + err.message);
    }
  };

  const refreshState = useCallback(async () => {
    if (!contract) return;
    try {
      const [buyer, seller, itemPrice, sellerStake, currentState, timeLeftSec, encryptedCredential] =
        await Promise.all([
          contract.buyer(),
          contract.seller(),
          contract.itemPrice(),
          contract.sellerStake(),
          contract.currentState(),
          contract.timeLeft(),
          contract.encryptedCredential(),
        ]);
      setChainInfo({
        buyer,
        seller,
        itemPrice,
        sellerStake,
        currentState: Number(currentState),
        timeLeftSec: Number(timeLeftSec),
        encryptedCredential,
      });
    } catch (err) {
      setError("Gagal membaca status kontrak: " + err.message);
    }
  }, [contract]);

  useEffect(() => {
    refreshState();
    const interval = setInterval(refreshState, 8000);
    return () => clearInterval(interval);
  }, [refreshState]);

  const isBuyer = account && chainInfo.buyer && account.toLowerCase() === chainInfo.buyer.toLowerCase();
  const isSeller = account && chainInfo.seller && account.toLowerCase() === chainInfo.seller.toLowerCase();
  const stateLabel = chainInfo.currentState !== null ? STATE_LABELS[chainInfo.currentState] : "-";

  const runTx = async (fn, label) => {
    setError("");
    setTxStatus(`Mengirim transaksi: ${label}...`);
    try {
      const tx = await fn();
      setTxStatus(`Menunggu konfirmasi: ${label}...`);
      await tx.wait();
      setTxStatus(`${label} berhasil dikonfirmasi.`);
      await refreshState();
    } catch (err) {
      setError(`Transaksi "${label}" gagal: ` + (err.reason || err.message));
      setTxStatus("");
    }
  };

  const handleGenerateKeys = () => {
    const { result, durationMs } = benchmark(() => generateRSAKeyPair());
    setRsaKeys(result);
    setBenchmarkMs((prev) => ({ ...prev, keygen: durationMs }));
  };

  const handleEncryptAndSubmit = async () => {
    if (!pastedPublicKey || !plaintextCredential) {
      setError("Isi public key pembeli dan kredensial dulu.");
      return;
    }
    try {
      const { result: payload, durationMs } = benchmark(() =>
        hybridEncrypt(plaintextCredential, pastedPublicKey)
      );
      setBenchmarkMs((prev) => ({ ...prev, encrypt: durationMs }));
      await runTx(() => contract.submitCredential(payload), "submitCredential");
    } catch (err) {
      setError("Enkripsi gagal: " + err.message);
    }
  };

  const handleDecrypt = () => {
    setError("");
    try {
      const { result: plaintext, durationMs } = benchmark(() =>
        hybridDecrypt(chainInfo.encryptedCredential, pastedPrivateKey || rsaKeys?.privateKeyPem)
      );
      setDecryptedResult(plaintext);
      setBenchmarkMs((prev) => ({ ...prev, decrypt: durationMs }));
    } catch (err) {
      setError("Dekripsi gagal: " + err.message + " (cek private key yang dipakai)");
    }
  };

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">◆</span>
          <div>
            <h1>RMT Escrow</h1>
            <p className="subtitle">Smart Contract Escrow Terdesentralisasi · Sepolia Testnet</p>
          </div>
        </div>
        {!account ? (
          <button className="btn btn-primary" onClick={connectWallet}>
            Hubungkan Wallet
          </button>
        ) : (
          <div className="account-chip">
            <span className="dot" />
            {shortAddr(account)}
          </div>
        )}
      </header>

      {wrongNetwork && (
        <div className="banner banner-warn">
          Jaringan wallet kamu bukan Sepolia.{" "}
          <button className="link-btn" onClick={switchToSepolia}>
            Ganti ke Sepolia
          </button>
        </div>
      )}
      {error && <div className="banner banner-error">{error}</div>}
      {txStatus && <div className="banner banner-info">{txStatus}</div>}

      <main className="grid">
        <section className="card">
          <h2>Status Kontrak</h2>
          <div className="state-badge" data-state={stateLabel}>
            {stateLabel}
          </div>
          <dl className="kv">
            <dt>Alamat Kontrak</dt>
            <dd className="mono">{shortAddr(CONTRACT_ADDRESS)}</dd>
            <dt>Pembeli</dt>
            <dd className="mono">{shortAddr(chainInfo.buyer)} {isBuyer && <span className="you-tag">kamu</span>}</dd>
            <dt>Penjual</dt>
            <dd className="mono">{shortAddr(chainInfo.seller)} {isSeller && <span className="you-tag">kamu</span>}</dd>
            <dt>Harga Item</dt>
            <dd>{chainInfo.itemPrice ? ethers.formatEther(chainInfo.itemPrice) : "-"} ETH</dd>
            <dt>Jaminan Penjual</dt>
            <dd>{chainInfo.sellerStake ? ethers.formatEther(chainInfo.sellerStake) : "-"} ETH</dd>
            {stateLabel === "AWAITING_SELLER_STAKE" && (
              <>
                <dt>Sisa Waktu Staking</dt>
                <dd>{formatCountdown(chainInfo.timeLeftSec)}</dd>
              </>
            )}
          </dl>
          <button className="btn btn-ghost" onClick={refreshState} disabled={!contract}>
            Muat Ulang Status
          </button>
        </section>

        <section className="card">
          <h2>1. Kunci RSA Pembeli</h2>
          <p className="hint">
            Dijalankan oleh <b>pembeli</b>. Simpan private key baik-baik — jangan pernah kirim ke siapa pun,
            termasuk penjual. Bagikan hanya public key ke penjual (lewat chat/off-chain).
          </p>
          {isBuyer ? (
            <>
              <button className="btn btn-secondary" onClick={handleGenerateKeys}>
                Buat Pasangan Kunci RSA-2048
              </button>
              {rsaKeys && (
                <>
                  <label>Public Key (kirim ke penjual)</label>
                  <textarea readOnly rows={5} value={rsaKeys.publicKeyPem} />
                  <label>Private Key (JANGAN dibagikan)</label>
                  <textarea readOnly rows={5} value={rsaKeys.privateKeyPem} />
                </>
              )}
            </>
          ) : (
            <p className="hint muted">Hubungkan wallet sebagai pembeli untuk membuat kunci.</p>
          )}
        </section>

        <section className="card">
          <h2>2. Setor Jaminan &amp; Kirim Kredensial (Penjual)</h2>
          {isSeller ? (
            <>
              {stateLabel === "AWAITING_SELLER_STAKE" && (
                <button
                  className="btn btn-primary"
                  onClick={() =>
                    runTx(
                      () => contract.depositStake({ value: chainInfo.sellerStake }),
                      "depositStake"
                    )
                  }
                >
                  Setor Jaminan ({chainInfo.sellerStake ? ethers.formatEther(chainInfo.sellerStake) : "-"} ETH)
                </button>
              )}

              {stateLabel === "AWAITING_CREDENTIAL" && (
                <>
                  <label>Public Key Pembeli (tempel dari pembeli)</label>
                  <textarea
                    rows={4}
                    placeholder="-----BEGIN PUBLIC KEY-----..."
                    value={pastedPublicKey}
                    onChange={(e) => setPastedPublicKey(e.target.value)}
                  />
                  <label>Kredensial Rahasia (password/link akun)</label>
                  <textarea
                    rows={3}
                    placeholder="Contoh: akun:JuaraArena99 pass:R4hasia!23"
                    value={plaintextCredential}
                    onChange={(e) => setPlaintextCredential(e.target.value)}
                  />
                  <button className="btn btn-primary" onClick={handleEncryptAndSubmit}>
                    Enkripsi (AES-RSA) &amp; Kirim ke Kontrak
                  </button>
                </>
              )}

              {stateLabel !== "AWAITING_SELLER_STAKE" && stateLabel !== "AWAITING_CREDENTIAL" && (
                <p className="hint muted">Tidak ada aksi penjual pada status ini.</p>
              )}
            </>
          ) : (
            <p className="hint muted">Hubungkan wallet sebagai penjual untuk mengakses aksi ini.</p>
          )}
        </section>

        <section className="card">
          <h2>3. Validasi &amp; Keputusan (Pembeli)</h2>
          {isBuyer ? (
            <>
              {stateLabel === "AWAITING_SELLER_STAKE" && chainInfo.timeLeftSec === 0 && (
                <button
                  className="btn btn-danger"
                  onClick={() => runTx(() => contract.refundIfSellerNoShow(), "refundIfSellerNoShow")}
                >
                  Batas Waktu Lewat — Tarik Kembali Dana
                </button>
              )}

              {stateLabel === "AWAITING_CONFIRMATION" && (
                <>
                  <label>Private Key Kamu (untuk dekripsi lokal, tidak dikirim ke mana pun)</label>
                  <textarea
                    rows={4}
                    placeholder="Tempel private key hasil generate di atas, atau gunakan otomatis"
                    value={pastedPrivateKey}
                    onChange={(e) => setPastedPrivateKey(e.target.value)}
                  />
                  <button className="btn btn-secondary" onClick={handleDecrypt}>
                    Dekripsi Kredensial dari Kontrak
                  </button>
                  {decryptedResult && (
                    <div className="decrypted-box">
                      <label>Hasil Dekripsi</label>
                      <pre>{decryptedResult}</pre>
                    </div>
                  )}

                  <div className="action-row">
                    <button
                      className="btn btn-primary"
                      onClick={() => runTx(() => contract.confirmDelivery(), "confirmDelivery")}
                    >
                      Valid — Konfirmasi &amp; Cairkan Dana
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={() => runTx(() => contract.slashSeller(), "slashSeller")}
                    >
                      Palsu/Kosong — Slash Penjual
                    </button>
                  </div>
                </>
              )}

              {stateLabel !== "AWAITING_CONFIRMATION" &&
                !(stateLabel === "AWAITING_SELLER_STAKE" && chainInfo.timeLeftSec === 0) && (
                  <p className="hint muted">Tidak ada aksi pembeli pada status ini.</p>
                )}
            </>
          ) : (
            <p className="hint muted">Hubungkan wallet sebagai pembeli untuk mengakses aksi ini.</p>
          )}
        </section>

        {benchmarkMs && (
          <section className="card card-wide">
            <h2>Data Benchmark</h2>
            <dl className="kv">
              {benchmarkMs.keygen !== undefined && (
                <>
                  <dt>Generate RSA-2048</dt>
                  <dd>{benchmarkMs.keygen.toFixed(2)} ms</dd>
                </>
              )}
              {benchmarkMs.encrypt !== undefined && (
                <>
                  <dt>Enkripsi Hibrida (AES+RSA)</dt>
                  <dd>{benchmarkMs.encrypt.toFixed(2)} ms</dd>
                </>
              )}
              {benchmarkMs.decrypt !== undefined && (
                <>
                  <dt>Dekripsi Hibrida (RSA+AES)</dt>
                  <dd>{benchmarkMs.decrypt.toFixed(2)} ms</dd>
                </>
              )}
            </dl>
          </section>
        )}
      </main>

      <footer className="footer">
        Dibuat untuk pengujian Kriptografi Hibrida AES-RSA + Smart Contract Ethereum (Sepolia Testnet)
      </footer>
    </div>
  );
}
