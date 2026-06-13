# quizz

express + mjs + sqlite3で構築した簡易クイズアプリです。
環境によってはlibsqlite3-devが必要です。
それなりに新しいnpmがある前提で、

```bash
npm install
```

で各種依存パッケージをインストールした後、

```bash
node index.mjs
```

で動きます。
セッションを抹消したい場合は

```bash
rm sessions.db
```

が手っ取り早いでしょう。
