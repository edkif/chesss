const fs = require("fs");
const zlib = require("zlib");
const readline = require("readline");
const { Readable } = require("stream");

const themes = ["mateIn1","mateIn2","mateIn3","fork","pin","skewer",
    "discoveredAttack","sacrifice","hangingPiece","backRankMate","deflection",
    "trappedPiece","promotion","opening","middlegame","endgame"];
const result = Object.fromEntries(themes.map(t => [t, []]));

async function main() {
    console.log("Скачиваю задачи...");
    const res = await fetch("https://database.lichess.org/lichess_db_puzzle.csv.zst");
    if (!res.ok) throw new Error("Ошибка загрузки " + res.status);
    const input = Readable.fromWeb(res.body);
    const lines = readline.createInterface({
        input: input.pipe(zlib.createZstdDecompress())
    });
    let count = 0;
    for await (const line of lines) {
        const [id, fen, moves, rating, , , , tags] = line.split(",");
        if (id === "PuzzleId" || !tags) continue;
        for (const t of tags.split(" ")) {
            if (result[t] && result[t].length < 250) {
                result[t].push({ fen, moves, rating });
            }
        }
        if (++count >= 200000 || themes.every(t => result[t].length >= 250)) break;
    }
    input.destroy();
    fs.writeFileSync("puzzles.json", JSON.stringify(result));
    console.log("Готово! Прочитано задач: " + count);
    process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });