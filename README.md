# Dog Club API

Express + mysql2 REST API az `owners` és `dogs` táblákra. A beadandó fájl: `backend-szatomi.js`.

## Indítás

```bash
docker compose up -d
pnpm install
pnpm start
```

Saját MySQL szerver esetén a `dog_club.sql` importálása után a `DB_HOST`, `DB_PORT`, `DB_USER`,
`DB_PASSWORD` környezeti változókkal állítható a kapcsolat (alapértelmezés: `root`, jelszó nélkül).

## Végpontok

| Metódus | Végpont |
| --- | --- |
| GET, POST | `/api/owners` |
| GET, PUT, DELETE | `/api/owners/:id` |
| GET | `/api/owners/:id/dogs` |
| GET, POST | `/api/dogs` |
| GET, PUT, DELETE | `/api/dogs/:id` |
| PUT | `/api/dogs/:id/owner` |
| GET | `/api/dogs/stats/by-breed` |
