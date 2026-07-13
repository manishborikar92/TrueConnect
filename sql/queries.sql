-- SQL CHALLENGE QUERIES FOR TRUECONNECT
-- Database: PostgreSQL

-- D1: Return the top 10 most active users in the last 7 days, ranked by total interactions (views + replies + reactions) descending
SELECT 
    u.id, 
    u.name, 
    u.email, 
    COUNT(i.id) AS total_interactions
FROM users u
JOIN interactions i ON u.id = i.user_id
WHERE i.created_at >= NOW() - INTERVAL '7 days'
GROUP BY u.id, u.name, u.email
ORDER BY total_interactions DESC
LIMIT 10;


-- D2: For a given user_id (placeholder :given_user_id), return all posts from users they interact with most, 
-- ordered by interaction frequency descending, limited to posts from the last 30 days.
WITH user_interactions AS (
    -- Calculate how many times the given user interacted with each author's posts in the last 30 days
    SELECT 
        p.user_id AS author_id,
        COUNT(i.id) AS interaction_count
    FROM interactions i
    JOIN posts p ON i.post_id = p.id
    WHERE i.user_id = :given_user_id
      AND i.created_at >= NOW() - INTERVAL '30 days'
    GROUP BY p.user_id
)
SELECT 
    posts.id AS post_id,
    posts.content,
    posts.user_id AS author_id,
    u.name AS author_name,
    ui.interaction_count,
    posts.created_at
FROM posts
JOIN user_interactions ui ON posts.user_id = ui.author_id
JOIN users u ON posts.user_id = u.id
WHERE posts.created_at >= NOW() - INTERVAL '30 days'
ORDER BY ui.interaction_count DESC, posts.created_at DESC;


-- D3: Find any posts that have been viewed more than 100 times but have zero reactions.
-- Return post_id, author_id, view_count, and created_at.
SELECT 
    p.id AS post_id,
    p.user_id AS author_id,
    COUNT(CASE WHEN i.type = 'view' THEN 1 END) AS view_count,
    p.created_at
FROM posts p
LEFT JOIN interactions i ON p.id = i.post_id
GROUP BY p.id, p.user_id, p.created_at
HAVING COUNT(CASE WHEN i.type = 'view' THEN 1 END) > 100
   AND COUNT(CASE WHEN i.type = 'reaction' THEN 1 END) = 0;


-- D4: Detect potential spam users — users who have created more than 20 posts in the last 24 hours.
-- Include their email and post count.
SELECT 
    u.id,
    u.name,
    u.email,
    COUNT(p.id) AS post_count
FROM users u
JOIN posts p ON u.id = p.user_id
WHERE p.created_at >= NOW() - INTERVAL '24 hours'
GROUP BY u.id, u.name, u.email
HAVING COUNT(p.id) > 20
ORDER BY post_count DESC;
