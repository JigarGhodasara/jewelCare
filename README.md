# JewelCare: frontend

The screens of JewelCare, made with React, TypeScript and Vite. The backend is not in this repository.

```bash
npm install
npm run dev      # http://localhost:5173, sends /api to http://127.0.0.1:4000
npm run build    # makes the folder dist
npm run check    # checks the types
```

Another backend for development: `API=http://address:port npm run dev`.

The app calls `/api/...` on its own address, so the web server in front must send `/api` to the backend.

## Vercel

Import this repository in Vercel and set two Environment Variables for Production, then deploy:

- `JEWEL_SERVER`: the backend's address, like `http://203.0.113.10:4000`
- `JEWEL_SECRET`: the key that `use-vercel.cmd` shows on the server

`for-vercel.mjs` sends `/api` to the backend. Never write the address or the key in this repository.
