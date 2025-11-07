# stomata-backend
# Farmer/Land Backend — API Docs untuk Frontend

Dokumen ini menjelaskan cara pakai API dari sisi **frontend** (Next.js/React atau SPA lain) untuk alur:
1) **Upload gambar** ke IPFS via Pinata, 2) **Pin JSON metadata** untuk Farmer & Land, 3) **Resolve tokenURI**, dan 4) **Encode call** untuk ProcessContract agar bisa dikirim oleh wallet pengguna (contoh: Panna/Metamask kompatibel ERC‑4337/EOA).

> **Catatan arsitektur**: Backend ini *tidak mem‐sign transaksi*. Ia hanya:
> - memvalidasi & mem‐pin metadata ke Pinata,
> - membaca data on‑chain (read‑only),
> - **meng‑encode** `to` & `data` untuk fungsi ProcessContract supaya FE dapat mengirim transaksi langsung dari wallet user.

---

## Base URL & Konvensi
- **Base URL**: `http://localhost:3000` (ubah sesuai environment)
- **Format error**: Selalu JSON
  ```json
  { "error": "<ErrorName|String>", "message": "<deskripsi>", "stack": "<opsional saat dev>" }
  ```
- **CORS**: Aktif. FE dapat memanggil langsung dari browser.
- **Auth**: Tidak ada (untuk MVP). Jika diperlukan, tambahkan header auth di reverse proxy/API gateway.

---

## Lingkungan FE yang Direkomendasikan
- **HTTP client**: `fetch` bawaan browser atau `axios`
- **File upload**: gunakan `FormData`
- **Wallet ops (optional)**: library pengelola wallet (contoh Panna SDK / EIP‑1193 provider). Endpoint `process/*-encode` akan mengembalikan `{ to, data }` yang siap dipakai di `eth_sendTransaction`/UserOp.

---

## Endpoints

### 1) Upload Gambar ke IPFS via Pinata
**POST** `/upload`

**Headers**: `multipart/form-data`

**Body (FormData)**:
- `file` (**wajib**) — file gambar (`image/*`), dibatasi `MAX_FILE_MB` (di‐set di sisi backend)
- `name` (opsional) — label pin di Pinata
- `cidVersion` (opsional, default `1`)

**Response 200**
```json
{
  "cid": "<IpfsHash>",
  "uri": "ipfs://<cid>",
  "gatewayUrl": "https://gateway.pinata.cloud/ipfs/<cid>",
  "size": 12345,
  "timestamp": "2025-11-07T…Z",
  "mime": "image/png",
  "name": "My Image"
}
```

**Contoh FE (TypeScript/React)**
```ts
async function uploadImage(file: File) {
  const fd = new FormData();
  fd.append("file", file); 
  fd.append("name", file.name); // (Opsional)
  fd.append("cidVersion", "1"); // (Opsional)

  const res = await fetch(`${process.env.NEXT_PUBLIC_API}/upload`, {
    method: "POST",
    body: fd,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json(); // { cid, uri, gatewayUrl, ... }
}
```

---

### 2) Farmer — Pin Metadata
**POST** `/farmers/pin`

**Body (JSON)** — minimal fields:
```json
{
  "company": { "name": "PT Agro" },
  "farmer": {
    "id": "F-001",
    "name": "Farmer A",
    "nik": "3201…",
    "age": 30,
    "gender": "M",
    "address": { "city": "Bandung", "province": "Jawa Barat" }
  },
  "ui": { "image": "ipfs://...", "tags": ["organic"] },
  "extraAttributes": [{ "trait_type": "region", "value": "West Java" }]
}
```

**Response 201**
```json
{ "cid": "<cid>", "tokenURI": "ipfs://<cid>" }
```

**Kemungkinan error**
- `400` — field wajib kosong / format salah
- `409` — `DUPLICATE_METADATA` (hash subset kanonik sudah pernah dipakai)
- `500` — kegagalan Pinata/Server


**GET** `/farmers/:tokenId`
- Mengembalikan `tokenURI` dan `httpURL` (gateway)
```json
{ "tokenId":"1","tokenURI":"ipfs://…","httpURL":"https://gateway…" }
```

**GET** `/farmers/contract/info`
- Info dasar kontrak: `{ address, name, symbol, totalSupply }`

**Contoh FE (mint call end‑to‑end)**
```ts
// 1) Pin metadata
const { tokenURI } = await (await fetch(`${API}/farmers/pin`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload)
})).json();

// 2) Panggil kontrak FarmerNFT di FE (contoh ethers v6)
import { ethers } from "ethers";
import { FARMER_NFT_ABI } from "./abi/FarmerNFT";

const provider = new ethers.BrowserProvider((window as any).ethereum);
const signer = await provider.getSigner();
const farmer = new ethers.Contract(process.env.NEXT_PUBLIC_FARMER_ADDRESS!, FARMER_NFT_ABI, signer);
const tx = await farmer.mintFarmer(await signer.getAddress(), tokenURI.replace("ipfs://", ""));
await tx.wait();
```

---

### 3) Land — Pin Metadata
**POST** `/lands/pin`

**Body (JSON)**
```json
{
  "company": { "name": "PT Agro" },
  "land": {
    "id": "L-001",
    "name": "Lahan A",
    "areaHa": 1.25,
    "location": { "lat": -6.9, "lng": 107.6 },
    "polygon": { "type": "Polygon", "coordinates": [[[107.6,-6.9],…]] }
  },
  "ui": { "image": "ipfs://…" },
  "extraAttributes": [{"trait_type":"soil","value":"Andisol"}]
}
```

**Response 201**
```json
{ "cid": "<cid>", "tokenURI": "ipfs://<cid>" }
```

**GET** `/lands/:tokenId`
```json
{ "tokenId":"1","tokenURI":"ipfs://…","httpURL":"https://gateway…" }
```

**Contoh FE (mint Land NFT)**
```ts
const { tokenURI } = await postJson(`${API}/lands/pin`, payload);
const provider = new ethers.BrowserProvider((window as any).ethereum);
const signer = await provider.getSigner();
const land = new ethers.Contract(process.env.NEXT_PUBLIC_LAND_ADDRESS!, LAND_NFT_ABI, signer);
const tx = await land.mintLand(await signer.getAddress(), tokenURI.replace("ipfs://", ""));
await tx.wait();
```

---

### 4) Process — Baca Mapping & Encode Transaksi

#### a. Cek farmer yang memegang suatu land
**GET** `/process/:landTokenId`

**Response 200**
```json
{ "landTokenId": "123", "farmerTokenId": "0" }
```
> `farmerTokenId == "0"` artinya belum ada mapping

#### b. Assign/Reassign (encoded)
**POST** `/process/assign-encode`

**Body**
```json
{ "landTokenId": 1, "farmerTokenId": 10 }
```

**Validasi backend**
- Ambil `tokenURI` `farmerTokenId` & `landTokenId`
- Resolve JSON dari IPFS (via `basePinataGateway` kontrak atau `BASE_PINATA_GATEWAY` env)
- **Wajib** `company.name` sama pada keduanya
- Tentukan fungsi:
  - belum ada mapping → `registerFarmerAndAssignLand(farmerTokenId, landTokenId)`
  - sudah ada & beda   → `reassignLandToFarmer(newFarmerTokenId, landTokenId)`
  - sudah sama         → `409` conflict

**Response 200**
```json
{
  "to": "0xProcessContract…",
  "function": "registerFarmerAndAssignLand",
  "data": "0xabcdef…",
  "note": "Kirim tx ini dari FE (panna)."
}
```

#### c. Unassign (encoded)
**POST** `/process/unassign-encode`

**Body**
```json
{ "landTokenId": 1 }
```

**Response 200**
```json
{
  "to": "0xProcessContract…",
  "function": "unassign",
  "data": "0xabc…",
  "note": "Kirim tx ini dari FE (panna)."
}
```

**Contoh FE — Kirim encoded tx via EIP‑1193 provider)**
```ts
const { to, data } = await postJson(`${API}/process/assign-encode`, { landTokenId, farmerTokenId });

// EOA (Metamask):
await (window as any).ethereum.request({
  method: "eth_sendTransaction",
  params: [{ to, data }]
});

// atau: jika pakai bundler/AA SDK, masukkan ke UserOperation sesuai SDK.
```

---


---

## Tabel Ringkas Endpoint

| Group    | Method & Path                   | Deskripsi                                      | Status utama      |
|----------|----------------------------------|------------------------------------------------|-------------------|
| Upload   | `POST /upload`                  | Upload gambar → Pinata IPFS                    | 200, 400, 500     |
| Farmer   | `POST /farmers/pin`             | Pin metadata farmer (JSON→IPFS)                | 201, 400, 409, 500|
| Farmer   | `POST /farmers/mark-minted`     | Tandai hash subset sebagai sudah di‑mint       | 200, 400          |
| Farmer   | `GET /farmers/:tokenId`         | Dapatkan `tokenURI` & `httpURL`                | 200, 404          |
| Farmer   | `GET /farmers/contract/info`    | Info kontrak (name, symbol, totalSupply)       | 200               |
| Land     | `POST /lands/pin`               | Pin metadata land (JSON→IPFS)                  | 201, 400, 409, 500|
| Land     | `GET /lands/:tokenId`           | Dapatkan `tokenURI` & `httpURL`                | 200, 404          |
| Process  | `GET /process/:landTokenId`     | Cek farmer pemilik land                        | 200               |
| Process  | `POST /process/assign-encode`   | Validasi & encode assign/reassign              | 200, 403, 409, 422|
| Process  | `POST /process/unassign-encode` | Validasi & encode unassign                     | 200, 409          |

---

## Tip Integrasi FE
1. **Selalu simpan** `cid` & `tokenURI` yang dikembalikan API di state FE untuk transparansi ke user.
2. **Tampilkan alasan error** dari field `message` agar UX jelas (mismatch company, dupe, dll.).
3. Untuk gambar, pakai `gatewayUrl` langsung untuk preview.
4. Saat mengirim encoded tx, **tampilkan konfirmasi** ke user (function name + parameter manusiawi).
5. Jika perlu memaksa gateway tertentu, set `NEXT_PUBLIC_BASE_PINATA_GATEWAY` dan arahkan resolusi `ipfs://` di FE.

---

## Environment Penting (Backend)
- `RPC_URL`, `CHAIN_ID`
- `FARMER_NFT_ADDRESS`, `LAND_NFT_ADDRESS`, `PROCESS_CONTRACT_ADDRESS`
- `PINATA_JWT`, `BASE_PINATA_GATEWAY` (opsional override)
- `MAX_FILE_MB`

FE **tidak** perlu mengetahui `PINATA_JWT`. FE hanya memanggil endpoint backend.
