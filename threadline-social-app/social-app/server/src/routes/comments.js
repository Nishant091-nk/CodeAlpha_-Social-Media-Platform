const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { isNonEmptyString } = require('../utils/validators');

// mergeParams lets us read :postId when this router is mounted at /api/posts/:postId/comments
const router = express.Router({ mergeParams: true });

function serializeComment(row) {
  return {
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    author: {
      id: row.author_id,
      username: row.author_username,
      displayName: row.author_display_name,
      avatarColor: row.author_avatar_color,
    },
  };
}

// GET /api/posts/:postId/comments
router.get('/', (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.postId);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const rows = db
    .prepare(
      `SELECT c.id, c.content, c.created_at,
              u.id AS author_id, u.username AS author_username,
              u.display_name AS author_display_name, u.avatar_color AS author_avatar_color
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC, c.id ASC`
    )
    .all(req.params.postId);

  res.json(rows.map(serializeComment));
});

// POST /api/posts/:postId/comments
router.post('/', requireAuth, (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.postId);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const { content } = req.body || {};
  if (!isNonEmptyString(content, 1000)) {
    return res.status(400).json({ error: 'Comment content is required (max 1000 characters).' });
  }

  const info = db
    .prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)')
    .run(req.params.postId, req.user.id, content.trim());

  const row = db
    .prepare(
      `SELECT c.id, c.content, c.created_at,
              u.id AS author_id, u.username AS author_username,
              u.display_name AS author_display_name, u.avatar_color AS author_avatar_color
       FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`
    )
    .get(info.lastInsertRowid);

  res.status(201).json(serializeComment(row));
});

// DELETE /api/posts/:postId/comments/:commentId — author-only
router.delete('/:commentId', requireAuth, (req, res) => {
  const comment = db.prepare('SELECT * FROM comments WHERE id = ? AND post_id = ?').get(
    req.params.commentId,
    req.params.postId
  );
  if (!comment) return res.status(404).json({ error: 'Comment not found.' });
  if (comment.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own comments.' });
  }
  db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.commentId);
  res.status(204).send();
});

module.exports = router;
