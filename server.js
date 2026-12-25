require('./pwa.js');const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const { Chess } = require("chess.js");

const files = {[`/lessons.html`]:`lessons.html`,
    "/": "arena.html",
    "/arena.html": "arena.html",
    "/index.html": "index.html",
    "/puzzles.json": "puzzles.json",
    "/chess.js": "node_modules/chess.js/dist/esm/chess.js",
    "/engine/stockfish.js": "engine/stockfish.js",
    "/engine/stockfish.wasm": "engine/stockfish.wasm"
};
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript",
    ".json": "application/json", ".wasm": "application/wasm" };

const server = http.createServer((req, res) => {
    const file = files[req.url.split("?")[0]];
    if (!file) { res.writeHead(404); return res.end(); }
    fs.readFile(path.join(__dirname, file), (err, data) => {
        if (err) { res.writeHead(404); return res.end("Нет файла " + file); }
        res.writeHead(200, { "Content-Type": types[path.extname(file)] });
        res.end(data);
    });
});

const DB = path.join(__dirname, "ratings.json");
const players = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, "utf8")) : {};
const save = () => fs.writeFileSync(DB, JSON.stringify(players));
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
let waiting = null;

function finish(room, winner, text) {
    if (room.over) return;
    room.over = true;
    for (const color of ["w", "b"]) {
        const ws = room[color];
        const player = players[ws.id];
        const old = player.rating;
        if (winner) player.rating = Math.max(0, old + (color === winner ? 8 : -6));
        send(ws, { type: "end", text, rating: player.rating, delta: player.rating - old });
        ws.room = null;
    }
    save();
}

new WebSocketServer({ server, maxPayload: 2000 }).on("connection", ws => {
    ws.on("message", raw => {
        let m;
        try { m = JSON.parse(raw); } catch { return; }
        if (!m) return;
        const room = ws.room;

        if (m.type === "find" && !room && typeof m.token === "string") {
            ws.id = "p_" + m.token.slice(0, 50);
            players[ws.id] ||= { rating: 1000 };
            players[ws.id].name = String(m.name || "Игрок").slice(0, 20);
            save();

            if (!waiting || waiting === ws || waiting.readyState !== 1 || waiting.id === ws.id) {
                waiting = ws;
                return send(ws, { type: "queued", rating: players[ws.id].rating });
            }
            const pair = Math.random() < 0.5 ? [waiting, ws] : [ws, waiting];
            waiting = null;
            const newRoom = { w: pair[0], b: pair[1], game: new Chess() };
            ["w", "b"].forEach(color => {
                const me = newRoom[color];
                const opp = players[newRoom[color === "w" ? "b" : "w"].id];
                me.room = newRoom;
                me.color = color;
                send(me, { type: "start", color, rating: players[me.id].rating,
                    opp: opp.name, oppRating: opp.rating });
            });
        }

        if (m.type === "cancel" && waiting === ws) waiting = null;
        if (!room) return;

        if (m.type === "resign") {
            finish(room, ws.color === "w" ? "b" : "w", "Соперник или вы сдались");
        }

        if (m.type === "move" && room.game.turn() === ws.color) {
            let move;
            try {
                move = room.game.move({ from: m.from, to: m.to, promotion: m.promotion });
            } catch { return; }
            const out = { type: "move", from: move.from, to: move.to, promotion: move.promotion };
            send(room.w, out);
            send(room.b, out);
            if (room.game.isCheckmate()) finish(room, ws.color, "Мат!");
            else if (room.game.isDraw()) finish(room, null, "Ничья");
        }
    });

    ws.on("close", () => {
        if (waiting === ws) waiting = null;
        if (ws.room) finish(ws.room, ws.color === "w" ? "b" : "w", "Игрок отключился");
    });
});

server.listen((process.env.PORT||3000), () => console.log("Открой http://localhost:3000"));
