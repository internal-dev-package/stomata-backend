import express from "express";
import multer from "multer";
const { PINATA_JWT, MAX_FILE_MB } = process.env;
import axios from "axios";
import FormData from "form-data";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\//.test(file.mimetype);
    cb(ok ? null : new Error("File harus bertipe gambar (image/*)"), ok);
  },
});


router.post("/", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Field 'file' wajib (multipart/form-data)" });
    }

    const filename = req.file.originalname || "image";
    const contentType = req.file.mimetype;
    const cidVersion = Number(req.body.cidVersion) || 1;
    const pinName = req.body.name || filename;

    // siapkan form untuk Pinata
    const form = new FormData();
    form.append("file", req.file.buffer, { filename, contentType });
    form.append("pinataOptions", JSON.stringify({ cidVersion }));
    form.append("pinataMetadata", JSON.stringify({ name: pinName }));

    // kirim ke Pinata
    const { data } = await axios.post(
      "https://api.pinata.cloud/pinning/pinFileToIPFS",
      form,
      {
        headers: {
          Authorization: `Bearer ${PINATA_JWT}`,
          ...form.getHeaders(),
        },
        maxBodyLength: Infinity,
        timeout: 60_000,
      }
    );

    // sukses
    return res.json({
      cid: data.IpfsHash,
      uri: `ipfs://${data.IpfsHash}`,
      gatewayUrl: `https://gateway.pinata.cloud/ipfs/${data.IpfsHash}`,
      size: data.PinSize,
      timestamp: data.Timestamp,
      mime: contentType,
      name: pinName,
    });
  } catch (err) {
    const apiErr = err.response?.data || err.message || String(err);
    return res.status(500).json({ error: apiErr });
  }
});

export default router;
