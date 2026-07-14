const express = require('express');
const db = require('../db');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { isNonEmptyString } = require('../utils/validators');

const router = express.Router();

function userSummary(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarColor: row.avatar_color,
    createdAt: row.created_at,
  };
}

// GET /api/users/:username — public profile with counts and follow state
router.get('/:username', optionalAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(req.params.username);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const followerCount = db
    .prepare('SELECT COUNT(*) AS n FROM follows WHERE following_id = ?')
    .get(user.id).n;
  const followingCount = db
    .prepare('SELECT COUNT(*) AS n FROM follows WHERE follower_id = ?')
    .get(user.id).n;
  const postCount = db
    .prepare('SELECT COUNT(*) AS n FROM posts WHERE user_id = ?')
    .get(user.id).n;

  let isFollowedByMe = false;
  if (req.user) {
    isFollowedByMe = !!db
      .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
      .get(req.user.id, user.id);
  }

  res.json({
    ...userSummary(user),
    followerCount,
    followingCount,
    postCount,
    isFollowedByMe,
    isMe: req.user ? req.user.id === user.id : false,
  });
});

// PUT /api/users/me — update the authenticated user's profile
router.put('/me', requireAuth, (req, res) => {
  const { displayName, bio } = req.body || {};
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

  const nextDisplayName = displayName !== undefined ? displayName : current.display_name;
  const nextBio = bio !== undefined ? bio : current.bio;

  if (!isNonEmptyString(nextDisplayName, 60)) {
    return res.status(400).json({ error: 'Display name is required (max 60 characters).' });
  }
  if (typeof nextBio !== 'string' || nextBio.length > 280) {
    return res.status(400).json({ error: 'Bio must be 280 characters or fewer.' });
  }

  db.prepare('UPDATE users SET display_name = ?, bio = ? WHERE id = ?').run(
    nextDisplayName,
    nextBio,
    req.user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json(userSummary(updated));
});

// POST /api/users/:id/follow — follow a user
router.post('/:id/follow', requireAuth, (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user.id) {
    return res.status(400).json({ error: 'You cannot follow yourself.' });
  }

  const target = db.prepare('SELECT id FROM users WHERE id = ?').get(targetId);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  try {
    db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(
      req.user.id,
      targetId
    );
  } catch (err) {
    if (!String(err.message).includes('UNIQUE')) throw err; // already following — treat as idempotent
  }

  res.status(201).json({ following: true });
});

// DELETE /api/users/:id/follow — unfollow a user
router.delete('/:id/follow', requireAuth, (req, res) => {
  const targetId = Number(req.params.id);
  db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(
    req.user.id,
    targetId
  );
  res.json({ following: false });
});

// GET /api/users/:id/followers
router.get('/:id/followers', (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.* FROM follows f
       JOIN users u ON u.id = f.follower_id
       WHERE f.following_id = ?
       ORDER BY f.created_at DESC`
    )
    .all(req.params.id);
  res.json(rows.map(userSummary));
});

// GET /api/users/:id/following
router.get('/:id/following', (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.* FROM follows f
       JOIN users u ON u.id = f.following_id
       WHERE f.follower_id = ?
       ORDER BY f.created_at DESC`
    )
    .all(req.params.id);
  res.json(rows.map(userSummary));
});

module.exports = router;
