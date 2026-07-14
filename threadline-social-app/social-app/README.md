# Threadline — Mini Social Media Platform

A small, complete social app: user accounts, posts, comments, likes, and a
follow system, with a JSON API backend and a vanilla HTML/CSS/JS frontend.

```
social-app/
├── server/                 Express.js API
│   ├── src/
│   │   ├── db/
│   │   │   ├── schema.sql  Table definitions
│   │   │   ├── index.js    SQLite connection + migration on boot
│   │   │   └── seed.js     Demo data (3 users, posts, comments, likes, follows)
│   │   ├── middleware/auth.js   JWT verification (required + optional)
│   │   ├── routes/         auth.js, users.js, posts.js, comments.js
│   │   ├── utils/validators.js
│   │   └── index.js        App bootstrap, static file serving
│   ├── package.json
│   └── .env.example
└── public/                 Static frontend (served by Express)
    ├── index.html
    ├── css/style.css
    └── js/{api.js, app.js}
```

## Stack

- **Backend:** Express.js + SQLite (via `better-sqlite3`) — a single file
  database, so there's nothing extra to install or run. Swapping in
  Postgres/MySQL later only touches `src/db/index.js`, since all queries go
  through parameterized `db.prepare(...)` calls.
- **Auth:** JWT bearer tokens, passwords hashed with bcrypt.
- **Frontend:** No framework or build step — plain HTML/CSS/JS, served
  directly by Express so the whole app runs from one process.

## Getting started

```bash
cd server
npm install
cp .env.example .env      # then set a real JWT_SECRET
npm run seed               # optional: adds 3 demo users with sample posts
npm start                  # http://localhost:4000
```

Open `http://localhost:4000` in a browser. If you ran the seed script, sign
in with `ava_writes` / `password123` (or `kenji_codes`, `mira_makes`).

For local development with auto-restart: `npm run dev`.

## Data model

| Table     | Purpose                                                    |
|-----------|-------------------------------------------------------------|
| users     | account + profile (username, email, password hash, bio)    |
| posts     | short text posts, one author each                          |
| comments  | replies to a post                                           |
| likes     | `(post_id, user_id)` pairs, unique constraint prevents double-likes |
| follows   | `(follower_id, following_id)` pairs; a `CHECK` blocks self-follows |

All foreign keys cascade on delete (deleting a user removes their posts,
comments, likes, and follow edges).

## API reference

All routes are prefixed with `/api`. Endpoints marked 🔒 require an
`Authorization: Bearer <token>` header.

### Auth
| Method | Path              | Description               |
|--------|-------------------|----------------------------|
| POST   | `/auth/register`  | Create an account, returns `{ token, user }` |
| POST   | `/auth/login`     | `{ identifier, password }` → `{ token, user }` |

### Users
| Method | Path                      | Description |
|--------|---------------------------|--------------|
| GET    | `/users/:username`        | Public profile + counts + follow state |
| PUT 🔒 | `/users/me`                | Update display name / bio |
| POST 🔒| `/users/:id/follow`        | Follow a user |
| DELETE🔒| `/users/:id/follow`       | Unfollow a user |
| GET    | `/users/:id/followers`     | List followers |
| GET    | `/users/:id/following`     | List who they follow |

### Posts
| Method  | Path                    | Description |
|---------|--------------------------|--------------|
| GET     | `/posts?scope=global`    | Public feed, paginated (`page`, `pageSize`) |
| GET     | `/posts?scope=following` | 🔒 Feed of people you follow (+ your own posts) |
| GET     | `/posts?user=:username`  | A single user's posts |
| POST 🔒 | `/posts`                 | Create a post — `{ content }` |
| GET     | `/posts/:id`             | Single post |
| DELETE🔒| `/posts/:id`             | Delete your own post |
| POST 🔒 | `/posts/:id/like`        | Like a post |
| DELETE🔒| `/posts/:id/like`        | Unlike a post |

### Comments
| Method  | Path                                  | Description |
|---------|----------------------------------------|--------------|
| GET     | `/posts/:postId/comments`             | List comments on a post |
| POST 🔒 | `/posts/:postId/comments`             | Add a comment — `{ content }` |
| DELETE🔒| `/posts/:postId/comments/:commentId`  | Delete your own comment |

## Security notes

- Passwords are hashed with bcrypt (10 rounds), never stored or returned in
  plain text.
- All SQL uses parameterized queries (`better-sqlite3` prepared statements) —
  no string-concatenated SQL anywhere.
- `/api/auth/*` is rate-limited (30 requests / 15 min per IP) to slow down
  credential stuffing.
- Ownership is checked server-side before any delete (a post or comment can
  only be deleted by its author), not just hidden in the UI.
- `JWT_SECRET` is required at boot — the server refuses to start without one
  so you can't accidentally deploy with a default secret.

## Notes on scaling this up

- Swap `better-sqlite3` for `pg` and rewrite `db/index.js` behind the same
  `db.prepare(...).run()/.get()/.all()`-shaped interface if you outgrow a
  single file database.
- Add refresh tokens / token revocation if you need logout-everywhere or
  shorter-lived access tokens.
- Pagination is offset-based for simplicity; move to keyset pagination
  (`WHERE created_at < ?`) if feeds get large.
