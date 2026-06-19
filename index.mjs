import express from "express";
import session from "express-session";
import sqlite3 from "better-sqlite3";
import path from "path";
import fs from "fs";

import sqlite3sessionstore from "better-sqlite3-session-store";

const SqliteStore = sqlite3sessionstore(session);

const sessionDb = new sqlite3("sessions.db");
const db = new sqlite3("data.db");

const app = express();
const problemInfo = JSON.parse(fs.readFileSync("probleminfo.json"));

app.set("view engine", "ejs");
app.use(express.urlencoded({ extended: false }));

app.use(
    session({
        name: "quizz.sid",
        resave: false,
        rolling: true,
        saveUninitialized: true,
        secret: process.env.SESSION_SECRET || "quizz_fallback_key",

        cookie: {
            maxAge: 24 * 60 * 60 * 1000,
            httpOnly: true,
        },

        store: new SqliteStore({
            client: sessionDb,
        }),
    })
);

function generateState (lv) {
    if (lv == 0) {
        return { lv: 0 };
    }
    if (lv == 1) {
        return { lv: 1, start: undefined, end: undefined, stage: 0, history: [] };
    }
    if (lv == 2) {
        return { lv: 2 };
    }
}

app.get("/", (req, res) => {
    if (req.session.state == null) {
        req.session.state = generateState(0);
    }

    const lv = req.session.state.lv;

    if (lv == 1) {
        // ゲーム終了画面
        if (problemInfo.problemcount < req.session.state.stage) {
            return res.render("gameend.ejs", { ...req.session.state, problemInfo });
        }

        // ゲーム画面
        return res.render("game.ejs", { ...req.session.state, ...problemInfo[`q${req.session.state.stage}`] });
    }

    // ランキングデータを取得
    const rankingData = db.prepare(`
        SELECT name, answer, correct, time, score, message, created_at
        FROM results
        ORDER BY score DESC, correct DESC, time ASC;
    `).all();

    // JST変換
    for (let row of rankingData) {
        const t = new Date(row.created_at);
        t.setHours(t.getHours() + 9);
        row.created_at = t.toLocaleString("ja-JP");
    }

    return res.render("index.ejs", { ...req.session.state, rankingData, problemInfo });
});

app.get("/problems", (req, res) => {
    if (req.session.state == null || req.session.state.lv != 2) {
        return res.status(403).send("Unauthrized.");
    }

    return res.render("problems.ejs", { problemInfo });
});

app.post("/start", (req, res) => {
    if (req.session.state == null) {
        return res.status(401).send("Access / first and enable cookie.");
    }

    if (req.session.state.lv != 0) {
        return res.status(401).send("Cannot start game.");
    }

    req.session.state = generateState(1);
    res.redirect("/");
});

app.post("/answer", (req, res) => {
    if (req.session.state == null) {
        return res.status(401).send("Access / first and enable cookie.");
    }
    if (req.session.state.lv != 1) {
        return res.status(401).send("You are not in game.");
    }

    // ゲームが終了していたら解答できなくする
    if (req.session.state.end != null) {
        return res.status(401).send("Game already finished.");
    }

    // 0 ~ 3で解答、不正なリクエストははじく
    const num = parseInt(req.body.choice);
    if (isNaN(num) || (num != 0 && num != 1 && num != 2 && num != 3)) {
        return res.status(400).send("Invalid request.");
    }

    if (0 < req.session.state.stage) {
        req.session.state.history.push(num);
    }
    req.session.state.stage += 1;

    if (req.session.state.stage == 1) {
        // タイマースタート
        req.session.state.start = Date.now();
    }
    if (problemInfo.problemcount < req.session.state.stage) {
        // タイマーストップ
        req.session.state.end = Date.now();
    }

    res.redirect("/");
});

app.post("/register", (req, res) => {
    if (req.session.state == null) {
        return res.status(401).send("Access / first and enable cookie.");
    }
    if (req.session.state.lv != 1) {
        return res.status(401).send("You are not in game.");
    }

    // ゲームが終了しているかチェック
    if (req.session.state.end == undefined) {
        return res.status(401).send("You don't finish the game yet.");
    }

    let name = req.body.name;
    let message = req.body.message;
    if (name == null || message == null) {
        return res.status(401).send("Invalid request.");
    }
    if (name == "") {
        name = "名無しのよっしん";
    }
    if (20 < name.length) {
        name = name.slice(0, 20);
    }
    if (100 < message.length) {
        message = message.slice(0, 100);
    }

    const answer = req.session.state.history.join("-");
    const time = Math.floor((req.session.state.end - req.session.state.start) / 1000);
    let correct = 0;
    for (let i = 0; i < problemInfo.problemcount; i++) {
        if (req.session.state.history[i] == problemInfo[`q${i + 1}`].correct) {
            correct++;
        }
    }
    const score = 180 * correct - time;

    // 登録
    // 解答履歴は{数字-数字}形式の文字列
    // timeは秒
    // scoreは300 * correct - time
    db.prepare(`
        INSERT INTO results (name, answer, correct, time, score, message) VALUES(
            ?,
            ?,
            ?,
            ?,
            ?,
            ?
        );
    `).run(name, answer, correct, time, score, message);

    // 次に切り替え
    req.session.state = generateState(2);

    res.redirect("/");
});

function canGetImage (state, path) {
    if (state == null) {
        return false;
    }
    const id = parseInt(path.slice(1));
    if (isNaN(id)) {
        return false;
    }

    if (state.lv == 1) {
        const stage = state.stage;
        if (id <= stage) {
            return true;
        }
    }
    if (1 < state.lv) {
        return true;
    }

    return false;
}

// 画像取得
app.get("/img/:path", (req, res) => {
    if (!canGetImage(req.session.state, req.params.path)) {
        return res.status(403).end();
    }

    return res.sendFile(path.resolve("problem_images", req.params.path));
});

const PORT = 8080;
app.listen(PORT, () => {
    console.log(`listening on port ${PORT}`);
});
