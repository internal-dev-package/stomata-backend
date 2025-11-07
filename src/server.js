import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import farmersRouter from "./routes/farmers.js";
import landsRouter from "./routes/lands.js";
import processRouter from "./routes/process.js";
import uploadRouter from "./routes/upload.js";




const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(morgan(process.env.NODE_ENV === "development" ? "dev" : "combined"));

app.use("/farmers", farmersRouter);
app.use("/lands", landsRouter);
app.use("/process", processRouter);
app.use("/upload", uploadRouter);
app.get("/", (_req, res) => res.json({ name: "FarmerNFT Backend (user-signer)", status: "OK" }));

app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({
    error: err.name || "Error",
    message: err.message || "Internal Server Error",
    stack: process.env.NODE_ENV === "development" ? err.stack : undefined
  });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Backend listening at http://localhost:${port}`));
