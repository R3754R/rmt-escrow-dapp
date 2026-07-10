# RMT Escrow DApp - Frontend

Frontend React untuk berinteraksi dengan smart contract `RMTEscrow` yang sudah dideploy ke Sepolia Testnet

## Sebelum Mulai - WAJIB DIISI

Buka `src/contractConfig.js`, ganti baris ini dengan alamat kontrak Sepolia kamu sendiri:

```js
export const CONTRACT_ADDRESS = "0xGANTI_DENGAN_ALAMAT_KONTRAK_KAMU";
```

Alamat ini yang muncul di Remix setelah kamu deploy (yang sudah kamu screenshot: `0xf1B689eD9DC192B089285feDa0b38D58691581b2`, dari gambar sebelumnya).

## Jalankan di Lokal (buat testing dulu sebelum deploy)

```bash
npm install
npm run dev
```

Buka `http://localhost:5173` di browser yang sudah ada ekstensi MetaMask (pastikan network di MetaMask sudah Sepolia)

# Prasyarat Sebelum Uji Coba (Penting)
Karena DApp ini berinteraksi langsung dengan jaringan blockchain, pastikan Anda telah menyiapkan:
1. **Wallet Web3 (MetaMask)** yang terinstall sebagai ekstensi browser
2. **Jaringan Sepolia Testnet** aktif di dalam MetaMask
3. **Saldo Sepolia ETH** yang cukup di kedua akun (Pembeli & Penjual) untuk membayar *Gas Fee* transaksi, bisa didapatkan melalui sepolia ethereum faucet by google cloud web3

## Cara Pakai (alur demo)

1. **Pembeli** connect wallet -> klik "Buat Pasangan Kunci RSA-2048" -> copy Public Key, kirim ke penjual lewat chat atau WA (di luar sistem, ini bagian penting kriptografi asimetris: distribusi kunci publik memang boleh lewat kanal terbuka)
2. **Penjual** connect wallet (pakai akun berbeda atau browser profile berbeda) -> setor jaminan (`depositStake`) -> tempel Public Key dari pembeli -> isi kredensial rahasia -> klik "Enkripsi & Kirim ke Kontrak"
3. **Pembeli** kembali connect -> tempel Private Key (yang di-generate di langkah 1) -> klik "Dekripsi Kredensial dari Kontrak" -> cek hasilnya valid atau tidak -> klik "Konfirmasi & Cairkan Dana" atau "Slash Penjual"

> [!WARNING]
> **ATURAN WAJIB SIMULASI AKUN**
> Sistem Escrow ini menggunakan sistem otorisasi berlapis (Role-Based Access) pada Smart Contract. Dosen/Penilai **WAJIB menggunakan 2 akun MetaMask yang berbeda** secara bergantian untuk menyimulasikan transaksi:
> - **Akun A** bertindak murni sebagai Pembeli
> - **Akun B** bertindak murni sebagai Penjual
> Jika mencoba melakukan fungsi Penjual (seperti `depositStake`) menggunakan Akun Pembeli, Smart Contract akan otomatis memblokir transaksi tersebut dan memunculkan error

Catatan: karena ini demo akademik, private key RSA disimpan sementara di memori browser (state React), TIDAK disimpan di manapun secara permanen, dan tidak pernah dikirim ke server atau blockchain. Untuk produksi sungguhan, private key idealnya dikelola lewat browser extension wallet terpisah, bukan textarea manual seperti ini




