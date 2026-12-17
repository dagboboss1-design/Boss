# Environment Variables Reference

Never commit real `.env` files, API keys, passwords, tokens, or secrets into GitHub. Configure these variables in your local `.env` file, AI Studio **Settings > Secrets**, or your hosting provider's environment settings (Vercel, Render, Railway, Cloud Run, etc.).

## Variable List

| Variable Name | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Optional (Recommended) | None | Server-side Google Gemini API key used by `@google/genai` (`ai.interactions.create`) in `server.ts` for `/api/chat`, `/api/build-app`, `/api/build-fullstack`, and `/api/fix-github-code`. If omitted, `/api/chat` falls back to the built-in offline engine and Strong Code templates. Never expose this key to client/browser code. |
| `APP_URL` | Optional | `http://localhost:3000` | The canonical URL where the application is hosted. Used for self-referential links and hosted preview routing. |
| `DAGBO_AI_MODEL` | Optional | `gemini-3.5-flash-lite` | Overrides the default Gemini model alias used by `getModelName()` in `server.ts`. Must be a supported `@google/genai` model (e.g., `gemini-3.5-flash-lite`, `gemini-4-hydrogen`, or `gemini-4-neon`). |
| `PORT` | Optional | `3000` | TCP port that the Express server (`server.ts`) listens on. |
| `NODE_ENV` | Optional | `development` | Set to `production` when running `npm start` after `npm run build` so Express serves the static `dist/` bundle instead of Vite dev middleware. |
| `DISABLE_HMR` | Optional | `false` | Used by `vite.config.ts`. Set to `true` in managed preview environments to disable Vite Hot Module Replacement and file watching. |

## Client-Provided Credentials (Runtime Only)

- **GitHub Personal Access Token (`githubToken`)**: Passed at runtime from request headers/body only when a user connects GitHub in the GitHub integration endpoints (`/api/github/*`) and never stored in server environment variables or source files.