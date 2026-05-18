# 3D Chess

Play chess in 3D in your browser. Built with [Three.js](https://threejs.org/) and [chess.js](https://github.com/jhlywa/chess.js).

- **vs Friend** — two players, same screen
- **vs Bot** — minimax AI with easy / medium / hard
- Drag to orbit the board · click to move

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Deploy to Vercel

1. Push this repo to GitHub (see below).
2. Go to [vercel.com/new](https://vercel.com/new) and import the repo.
3. Vercel auto-detects Vite — leave **Build Command** as `npm run build` and **Output Directory** as `dist`.
4. Deploy.

### Enable Analytics

After the first deploy:

1. Open your project on [vercel.com](https://vercel.com).
2. Go to **Analytics** → **Enable**.
3. (Optional) **Speed Insights** → **Enable** for Core Web Vitals.

Analytics only record traffic on your **production** Vercel URL (not `localhost`). The app already includes `@vercel/analytics` and `@vercel/speed-insights`.

## Push to GitHub

From this folder:

```bash
git init
git add .
git commit -m "Initial commit: 3D chess with bot and Vercel analytics"
```

Create a new repo on GitHub (empty, no README), then:

```bash
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/3d-chess.git
git push -u origin main
```

Or with GitHub CLI:

```bash
gh repo create 3d-chess --public --source=. --push
```

## Tech

- [Vite](https://vitejs.dev/)
- [Three.js](https://threejs.org/)
- [chess.js](https://github.com/jhlywa/chess.js)

## License

MIT
