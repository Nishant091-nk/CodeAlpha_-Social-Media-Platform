const express = require('express');
const db = require('../db');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { isNonEmptyString } = require('../utils/validators');

const router = express.Router();

const POST_SELECT = `
  SELECT
    p.id, p.content, p.created_at,
    u.id AS author_id, u.username AS author_username,
    u.display_name AS author_display_name, u.avatar_color AS author_avatar_color,
    (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
  FROM posts p
  JOIN users u ON u.id = p.user_id
`;

function serializePost(row, likedPostIds) {
  return {
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    likeCount: row.like_count,
    commentCount: row.comment_count,
    isLikedByMe: likedPostIds ? likedPostIds.has(row.id) : false,
    author: {
      id: row.author_id,
      username: row.author_username,
      displayName: row.author_display_name,
      avatarColor: row.author_avatar_color,
    },
  };
}

// Given a list of raw post rows and the current viewer, work out which posts
// the viewer has liked in a single query (avoids N+1 lookups).
function likedSetFor(userId, postRows) {
  if (!userId || postRows.length === 0) return new Set();
  const ids = postRows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT post_id FROM likes WHERE user_id = ? AND post_id IN (${placeholders})`)
    .all(userId, ...ids);
  return new Set(rows.map((r) => r.post_id));
}

// GET /api/posts?scope=global|following&user=username&page=1&pageSize=20
router.get('/', optionalAuth, (req, res) => {
  const scope = req.query.scope === 'following' ? 'following' : 'global';
  const pageSize = Math.min(Number(req.query.pageSize) || 20, 50);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const offset = (page - 1) * pageSize;

  let rows;
  if (req.query.user) {
    const author = db.prepare('SELECT id FROM users WHERE username = ?').get(req.query.user);
    if (!author) return res.status(404).json({ error: 'User not found.' });
    rows = db
      .prepare(`${POST_SELECT} WHERE p.user_id = ? ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`)
      .all(author.id, pageSize, offset);
  } else if (scope === 'following') {
    if (!req.user) return res.status(401).json({ error: 'Sign in to see your following feed.' });
    rows = db
      .prepare(
        `${POST_SELECT}
         WHERE p.user_id IN (SELECT following_id FROM follows WHERE follower_id = ?)
            OR p.user_id = ?
         ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`
      )
      .all(req.user.id, req.user.id, pageSize, offset);
  } else {
    rows = db
      .prepare(`${POST_SELECT} ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`)
      .all(pageSize, offset);
  }

  const liked = likedSetFor(req.user && req.user.id, rows);
  res.json(rows.map((r) => serializePost(r, liked)));
});

// POST /api/posts — create a post
router.post('/', requireAuth, (req, res) => {
  const { content } = req.body || {};
  if (!isNonEmptyString(content, 2000)) {
    return res.status(400).json({ error: 'Post content is required (max 2000 characters).' });
  }

  const info = db
    .prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)')
    .run(req.user.id, content.trim());

  const row = db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(info.lastInsertRowid);
  res.status(201).json(serializePost(row));
});

// GET /api/posts/:id — single post
router.get('/:id', optionalAuth, (req, res) => {
  const row = db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Post not found.' });
  const liked = likedSetFor(req.user && req.user.id, [row]);
  res.json(serializePost(row, liked));
});

// DELETE /api/posts/:id — author-only
router.delete('/:id', requireAuth, (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own posts.' });
  }
  db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

// POST /api/posts/:id/like
router.post('/:id/like', requireAuth, (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  try {
    db.prepare('INSERT INTO likes (post_id, user_id) VALUES (?, ?)').run(
      req.params.id,
      req.user.id
    );
  } catch (err) {
    if (!String(err.message).includes('UNIQUE')) throw err; // already liked — idempotent
  }

  const likeCount = db
    .prepare('SELECT COUNT(*) AS n FROM likes WHERE post_id = ?')
    .get(req.params.id).n;
  res.status(201).json({ isLikedByMe: true, likeCount });
});

// DELETE /api/posts/:id/like
router.delete('/:id/like', requireAuth, (req, res) => {
  db.prepare('DELETE FROM likes WHERE post_id = ? AND user_id = ?').run(
    req.params.id,
    req.user.id
  );
  const likeCount = db
    .prepare('SELECT COUNT(*) AS n FROM likes WHERE post_id = ?')
    .get(req.params.id).n;
  res.json({ isLikedByMe: false, likeCount });
});

module.exports = router;
