import CryptoJS from "crypto-js";
import forge from "node-forge";

/**
 * Membuat pasangan kunci RSA-2048 (dijalankan oleh PEMBELI).
 * Public key dibagikan ke penjual (di luar sistem, mis. chat),
 * private key TIDAK PERNAH dikirim ke mana pun dan hanya dipakai
 * lokal di browser pembeli untuk dekripsi.
 */
export function generateRSAKeyPair() {
  const keypair = forge.pki.rsa.generateKeyPair({ bits: 2048 });
  return {
    publicKeyPem: forge.pki.publicKeyToPem(keypair.publicKey),
    privateKeyPem: forge.pki.privateKeyToPem(keypair.privateKey),
  };
}

/**
 * Enkripsi Hibrida (dijalankan oleh PENJUAL sebelum submitCredential).
 * 1. Teks asli dienkripsi dengan AES-256 (kunci simetris acak).
 * 2. Kunci AES tsb dibungkus dengan RSA public key milik pembeli.
 * Hasil akhir yang disimpan on-chain adalah gabungan ciphertext + key terenkripsi + IV.
 */
export function hybridEncrypt(plaintext, buyerPublicKeyPem) {
  // 1. Buat kunci AES-256 acak (32 byte) dan IV (16 byte)
  const aesKey = forge.random.getBytesSync(32);
  const iv = forge.random.getBytesSync(16);

  // 2. Enkripsi plaintext dengan AES-256-CBC
  const cipher = forge.cipher.createCipher("AES-CBC", aesKey);
  cipher.start({ iv });
  cipher.update(forge.util.createBuffer(plaintext, "utf8"));
  cipher.finish();
  const ciphertextB64 = forge.util.encode64(cipher.output.getBytes());

  // 3. Bungkus kunci AES pakai RSA-OAEP dengan public key pembeli
  const publicKey = forge.pki.publicKeyFromPem(buyerPublicKeyPem);
  const encryptedKey = publicKey.encrypt(aesKey, "RSA-OAEP", {
    md: forge.md.sha256.create(),
  });
  const encryptedKeyB64 = forge.util.encode64(encryptedKey);
  const ivB64 = forge.util.encode64(iv);

  // 4. Gabungkan semua jadi satu payload JSON string (inilah yang disimpan on-chain)
  return JSON.stringify({
    v: 1, // versi skema, buat jaga-jaga kalau nanti mau ganti algoritma
    ciphertext: ciphertextB64,
    encryptedKey: encryptedKeyB64,
    iv: ivB64,
  });
}

/**
 * Dekripsi Hibrida (dijalankan oleh PEMBELI setelah membaca encryptedCredential dari kontrak).
 * 1. Buka kunci AES memakai RSA private key pembeli.
 * 2. Pakai kunci AES itu untuk dekripsi ciphertext jadi plaintext asli.
 */
export function hybridDecrypt(payloadJSON, buyerPrivateKeyPem) {
  const payload = JSON.parse(payloadJSON);
  const privateKey = forge.pki.privateKeyFromPem(buyerPrivateKeyPem);

  const encryptedKeyBytes = forge.util.decode64(payload.encryptedKey);
  const aesKey = privateKey.decrypt(encryptedKeyBytes, "RSA-OAEP", {
    md: forge.md.sha256.create(),
  });

  const ivBytes = forge.util.decode64(payload.iv);
  const ciphertextBytes = forge.util.decode64(payload.ciphertext);

  const decipher = forge.cipher.createDecipher("AES-CBC", aesKey);
  decipher.start({ iv: ivBytes });
  decipher.update(forge.util.createBuffer(ciphertextBytes));
  const success = decipher.finish();

  if (!success) {
    throw new Error("Dekripsi gagal, kemungkinan private key salah atau data korup.");
  }

  return decipher.output.toString("utf8");
}

/**
 * Utilitas benchmark sederhana untuk mengukur waktu proses enkripsi/dekripsi.
 * Berguna untuk data kuantitatif "efisiensi" di laporan (Bab 3 Hasil dan Pembahasan).
 */
export function benchmark(fn) {
  const start = performance.now();
  const result = fn();
  const durationMs = performance.now() - start;
  return { result, durationMs };
}
