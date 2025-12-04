// server.js
// Secure Chat Server - Render Ready + Mobile Access + Socket.IO + Uploads

const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const Database = require('better-sqlite3');
const { Server } = require('socket.io');

const APP_ROOT = __dirname;
const PUBLIC_DIR = path.join(APP_ROOT, "public");
const UPLOADS_DIR = path.join(PUBLIC_DIR, "uploads");

// Ensure uploads directory exists
if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Multer storage for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        const base = path.basename(file.originalname, ext).replace(/[^a-z0-9\-_]/gi, "_");
        const filename = `${Date.now()}-${uuidv4()}-${base}${ext}`;
        cb(null, filename);
    }
});

const upload = multer({ storage });

const app = express();
const server = http.createServer(app);

// 🔥 IMPORTANT FIX: Allow socket.io from any device / any network / Render
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// PORT FIX: Use Render's port or default to 3001 for your laptop
const PORT = process.env.PORT || 3001;

// ---------- DATABASE SETUP ----------
const DB_PATH = path.join(APP_ROOT, "db", "messages.sqlite");
const DB_DIR = path.dirname(DB_PATH);

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    room_id TEXT,
    username TEXT,
    content TEXT,
    type TEXT,
    created_at INTEGER
);
`);

function storeMessage(msg) {
    const stmt = db.prepare(
        `INSERT INTO messages (id, room_id, username, content, type, created_at)
         VALUES (@id, @room_id, @username, @content, @type, @created_at)`
    );
    stmt.run(msg);
}

// ---------- STATIC FILE HOSTING ----------
app.use("/uploads", express.static(UPLOADS_DIR));
app.use(express.static(PUBLIC_DIR));

// Upload endpoint
app.post("/upload", upload.single("file"), (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No file" });

    res.json({
        url: `/uploads/${req.file.filename}`,
        filename: req.file.originalname
    });
});

// Serve index.html
app.get("/", (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// ---------- SOCKET.IO LOGIC ----------
io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join", ({ roomId, username }) => {
        if (!roomId) roomId = "room-" + uuidv4();

        socket.join(roomId);
        socket.data.roomId = roomId;
        socket.data.username = username || "Anonymous";

        socket.emit("joined", { roomId });
        socket.to(roomId).emit("user-joined", {
            id: socket.id,
            username: socket.data.username
        });

        console.log(`${socket.data.username} joined ${roomId}`);
    });

    socket.on("message", (msg) => {
        const messageData = {
            id: "msg-" + uuidv4(),
            room_id: msg.roomId,
            username: msg.username,
            content: msg.text,
            type: "text",
            created_at: Date.now()
        };

        storeMessage(messageData);

        io.to(msg.roomId).emit("message", {
            username: msg.username,
            text: msg.text,
            ts: Date.now()
        });
    });

    socket.on("file", (fileMsg) => {
        const fileData = {
            id: "file-" + uuidv4(),
            room_id: fileMsg.roomId,
            username: fileMsg.username,
            content: JSON.stringify({
                url: fileMsg.url,
                filename: fileMsg.filename
            }),
            type: "file",
            created_at: Date.now()
        };

        storeMessage(fileData);

        io.to(fileMsg.roomId).emit("file", {
            username: fileMsg.username,
            url: fileMsg.url,
            filename: fileMsg.filename,
            ts: Date.now()
        });
    });

    socket.on("disconnect", () => {
        console.log("User disconnected:", socket.id);
        const room = socket.data.roomId;
        if (room) {
            socket.to(room).emit("user-left", {
                id: socket.id,
                username: socket.data.username
            });
        }
    });
});

// ---------- START SERVER ----------
server.listen(PORT, "0.0.0.0", () => {
    console.log(`🟢 Server running on port ${PORT}`);
});