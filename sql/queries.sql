USE nba_app;

-- Sample input variables for Deliverable 4 queries (Q1-Q13)
SET @team = 'CHI', @opponent = 'DEN', @matchup_season = 2,
    @from_date = '2025-10-01', @as_of = '2026-11-25';
SET @season = 2, @player = 11, @comparison_player = 24, @review_user = 3;
SET @demo_game = 21, @demo_time = '2026-11-25 12:00:00', @away_pick = 16,
    @demo_user = 48004, @demo_prediction = 480041, @first_prediction = 480042;

-- Q1 (R14, R21): Create a view of completed player appearances with opponent and season.
CREATE OR REPLACE VIEW completed_player_games AS
SELECT p.player_id, pl.name AS player, g.game_id, g.scheduled_at,
       s.season_id, s.label AS season, t.abbreviation AS team,
       o.abbreviation AS opponent, p.role, p.minutes, p.points,
       p.assists, p.rebounds, p.fg_made, p.fg_attempted
FROM participation AS p
JOIN player AS pl ON pl.player_id = p.player_id
JOIN game AS g ON g.game_id = p.game_id
JOIN season AS s ON s.season_id = g.season_id
JOIN team AS t ON t.team_id = p.team_id
JOIN team AS o ON o.team_id = CASE
    WHEN p.team_id = g.home_team_id THEN g.away_team_id
    ELSE g.home_team_id
END
WHERE g.status = 'Final';

SELECT COUNT(*) AS appearances_in_view FROM completed_player_games;

-- Q2 (R21): Filter game logs by team, opponent, season and date range.
SELECT player, game_id, scheduled_at, role, minutes, points, assists, rebounds
FROM completed_player_games
WHERE team = @team
  AND opponent = @opponent
  AND season_id = @matchup_season
  AND scheduled_at >= @from_date
  AND scheduled_at < @as_of
ORDER BY scheduled_at, game_id, player_id;

-- Q3 (R22): Average points, assists and minutes over each player's last three appearances.
WITH recent AS (
    SELECT player_id, player, points, assists, minutes,
           ROW_NUMBER() OVER (
               PARTITION BY player_id ORDER BY scheduled_at DESC, game_id DESC
           ) AS appearance_number
    FROM completed_player_games
    WHERE scheduled_at < @as_of
)
SELECT player_id, player, COUNT(*) AS games,
       ROUND(AVG(points), 2) AS avg_points,
       ROUND(AVG(assists), 2) AS avg_assists,
       ROUND(AVG(minutes), 2) AS avg_minutes
FROM recent
WHERE appearance_number <= 3
GROUP BY player_id, player
ORDER BY player_id;

-- Q4 (R22): Show a selected player's averages by season where they appeared.
SELECT season, COUNT(*) AS games,
       ROUND(AVG(points), 2) AS avg_points,
       ROUND(AVG(assists), 2) AS avg_assists,
       ROUND(AVG(minutes), 2) AS avg_minutes
FROM completed_player_games
WHERE player_id = @player AND season_id IN (1, 2, 3)
GROUP BY season_id, season
ORDER BY season_id;

-- Q5 (R23): Compare selected players in one season using attempt-weighted percentages.
WITH game_threes AS (
    SELECT player_id, game_id,
           SUM(three_made) AS makes,
           SUM(three_attempted) AS attempts
    FROM court_area_shot
    GROUP BY player_id, game_id
)
SELECT a.player_id, a.player, COUNT(*) AS games,
       ROUND(AVG(a.points), 2) AS avg_points,
       ROUND(AVG(a.assists), 2) AS avg_assists,
       ROUND(AVG(a.minutes), 2) AS avg_minutes,
       ROUND(100 * SUM(a.fg_made) / NULLIF(SUM(a.fg_attempted), 0), 2) AS fg_pct,
       COUNT(g.attempts) AS games_with_area_data,
       ROUND(100 * SUM(g.makes) / NULLIF(SUM(g.attempts), 0), 2) AS recorded_three_pct
FROM completed_player_games AS a
LEFT JOIN game_threes AS g
  ON g.player_id = a.player_id AND g.game_id = a.game_id
WHERE a.season_id = @season
  AND a.player_id IN (@player, @comparison_player)
GROUP BY a.player_id, a.player
ORDER BY a.player_id;

-- Q6 (R14, R23): Compare regular contributors with at least three appearances in the season.
SELECT player_id, player, COUNT(*) AS games,
       ROUND(AVG(points), 2) AS avg_points,
       ROUND(AVG(minutes), 2) AS avg_minutes
FROM completed_player_games
WHERE season_id = @season
GROUP BY player_id, player
HAVING COUNT(*) >= 3
ORDER BY avg_points DESC, player_id;

-- Q7 (R15): Find the most attempted three-point area (or tied areas) for each player.
WITH areas AS (
    SELECT a.player_id, a.player, c.area,
           SUM(c.three_made) AS makes,
           SUM(c.three_attempted) AS attempts
    FROM completed_player_games AS a
    JOIN court_area_shot AS c
      ON c.player_id = a.player_id AND c.game_id = a.game_id
    WHERE a.season_id = @season
    GROUP BY a.player_id, a.player, c.area
    HAVING SUM(c.three_attempted) >= 3
), ranked AS (
    SELECT areas.*,
           DENSE_RANK() OVER (
               PARTITION BY player_id ORDER BY attempts DESC
           ) AS area_rank
    FROM areas
)
SELECT player, area, makes, attempts,
       ROUND(100 * makes / attempts, 2) AS three_pct
FROM ranked
WHERE area_rank = 1
ORDER BY player_id, area;

-- Q8 (R24): Count active injuries for each team's roster on a selected date, including zeros.
SELECT t.abbreviation,
       COUNT(i.injury_id) AS active_injuries,
       COUNT(DISTINCT i.player_id) AS injured_players,
       COUNT(CASE WHEN i.severity = 'Severe' THEN 1 END) AS severe_injuries
FROM team AS t
LEFT JOIN team_membership AS m
  ON m.team_id = t.team_id
 AND m.start_date <= @as_of
 AND (m.end_date IS NULL OR m.end_date >= @as_of)
LEFT JOIN injury AS i
  ON i.player_id = m.player_id
 AND i.report_date <= @as_of
 AND (i.recovery_date IS NULL OR i.recovery_date > @as_of)
GROUP BY t.team_id, t.abbreviation
ORDER BY active_injuries DESC, t.abbreviation;

-- Q9 (R24): Count reports by severity for teams with at least two historical injuries.
SELECT t.abbreviation,
       COUNT(*) AS reports,
       COUNT(CASE WHEN i.severity = 'Mild' THEN 1 END) AS mild,
       COUNT(CASE WHEN i.severity = 'Moderate' THEN 1 END) AS moderate,
       COUNT(CASE WHEN i.severity = 'Severe' THEN 1 END) AS severe,
       COUNT(CASE WHEN i.severity IS NULL THEN 1 END) AS severity_unknown
FROM injury AS i
JOIN team_membership AS m
  ON m.player_id = i.player_id
 AND m.start_date <= i.report_date
 AND (m.end_date IS NULL OR m.end_date >= i.report_date)
JOIN team AS t ON t.team_id = m.team_id
WHERE i.report_date <= @as_of
GROUP BY t.team_id, t.abbreviation
HAVING COUNT(*) >= 2
ORDER BY reports DESC, t.abbreviation;

-- Q10 (R25): Review a user's predictions, reasoning and actual results when available.
SELECT p.prediction_id, u.display_name, p.created_at, g.game_id,
       h.abbreviation AS home_team, a.abbreviation AS away_team,
       g.home_points, g.away_points, p.reasoning,
       picked.abbreviation AS picked_winner,
       CASE
           WHEN g.status = 'Final' THEN CASE
               WHEN g.home_points > g.away_points THEN h.abbreviation
               WHEN g.away_points > g.home_points THEN a.abbreviation
           END
       END AS actual_winner,
       pl.name AS predicted_player, p.expected_points,
       CASE WHEN g.status = 'Final' THEN played.points END AS actual_points
FROM prediction AS p
JOIN app_user AS u ON u.user_id = p.user_id
JOIN game AS g ON g.game_id = p.game_id
JOIN team AS h ON h.team_id = g.home_team_id
JOIN team AS a ON a.team_id = g.away_team_id
LEFT JOIN team AS picked ON picked.team_id = p.winner_team_id
LEFT JOIN player AS pl ON pl.player_id = p.player_id
LEFT JOIN participation AS played
  ON played.player_id = p.player_id AND played.game_id = p.game_id
WHERE u.user_id = @review_user
ORDER BY p.created_at DESC, p.prediction_id DESC;

-- Q11 (R19, R20): Insert a game-winner prediction through its foreign keys and verify it.
INSERT INTO prediction (
    prediction_id, user_id, game_id, created_at, reasoning, winner_team_id
)
SELECT @demo_prediction, u.user_id, g.game_id, @demo_time,
       'Home team has the stronger recent form', g.home_team_id
FROM game AS g
JOIN app_user AS u ON u.user_id = @review_user
WHERE g.game_id = @demo_game
  AND g.status = 'Scheduled'
  AND @demo_time < g.scheduled_at;

SELECT p.prediction_id, u.display_name, p.game_id, t.abbreviation AS picked_winner
FROM prediction AS p
JOIN app_user AS u ON u.user_id = p.user_id
JOIN team AS t ON t.team_id = p.winner_team_id
WHERE p.prediction_id = @demo_prediction;

-- Q12 (R18, R19, R20): Create a user and their first prediction atomically, then verify both rows.
START TRANSACTION;
INSERT INTO app_user (user_id, display_name) VALUES (@demo_user, 'D4 Demo User');
INSERT INTO prediction (
    prediction_id, user_id, game_id, created_at, reasoning, winner_team_id
) VALUES (
    @first_prediction, @demo_user, @demo_game, @demo_time,
    'Backing the away team in this matchup', @away_pick
);
COMMIT;

SELECT u.user_id, u.display_name, p.prediction_id, p.game_id,
       t.abbreviation AS picked_winner
FROM app_user AS u
JOIN prediction AS p ON p.user_id = u.user_id
JOIN team AS t ON t.team_id = p.winner_team_id
WHERE u.user_id = @demo_user AND p.prediction_id = @first_prediction;

-- Q13 (R18, R20): Delete the demo user and show the prediction's ON DELETE CASCADE.
START TRANSACTION;
SELECT COUNT(*) AS predictions_before_delete
FROM prediction WHERE prediction_id = @first_prediction;
DELETE FROM app_user WHERE user_id = @demo_user;
SELECT COUNT(*) AS predictions_after_delete
FROM prediction WHERE prediction_id = @first_prediction;
DELETE FROM prediction WHERE prediction_id = @demo_prediction;
COMMIT;


-- Q14 (R10): Show each player's team membership history.
SELECT p.player_id,
       p.name AS player,
       t.abbreviation AS team,
       m.start_date,
       m.end_date
FROM team_membership AS m
JOIN player AS p ON p.player_id = m.player_id
JOIN team AS t ON t.team_id = m.team_id
ORDER BY p.name, p.player_id, m.start_date;

-- Q15 (R1): Show the positions assigned to a selected player.
SELECT p.player_id,
       p.name AS player,
       pp.position
FROM player AS p
JOIN player_position AS pp ON pp.player_id = p.player_id
WHERE p.player_id = 11
ORDER BY pp.position;

-- Q16 (R5, R7, R8, R9): Show a game's date, type, status, teams, season, and arena.
SELECT g.game_id,
       g.scheduled_at,
       g.game_type,
       g.status,
       home.abbreviation AS home_team,
       away.abbreviation AS away_team,
       s.label AS season,
       a.name AS arena
FROM game AS g
JOIN team AS home ON home.team_id = g.home_team_id
JOIN team AS away ON away.team_id = g.away_team_id
JOIN season AS s ON s.season_id = g.season_id
JOIN arena AS a ON a.arena_id = g.arena_id
WHERE g.game_id = 21;

-- Q17 (R6): Show scores and attendance for completed games.
SELECT g.game_id,
       g.scheduled_at,
       home.abbreviation AS home_team,
       g.home_points,
       away.abbreviation AS away_team,
       g.away_points,
       g.attendance
FROM game AS g
JOIN team AS home ON home.team_id = g.home_team_id
JOIN team AS away ON away.team_id = g.away_team_id
WHERE g.status = 'Final'
ORDER BY g.scheduled_at DESC, g.game_id DESC;

-- Q18 (R19, R20): Review existing player-points predictions and compare them with actual points when available.
SELECT p.prediction_id,
       u.display_name,
       p.created_at,
       g.game_id,
       g.scheduled_at,
       pl.name AS predicted_player,
       p.expected_points,
       CASE WHEN g.status = 'Final' THEN played.points END AS actual_points,
       CASE
           WHEN g.status <> 'Final' THEN 'Pending'
           WHEN played.points = p.expected_points THEN 'Exact'
           WHEN played.points > p.expected_points THEN 'Predicted too low'
           ELSE 'Predicted too high'
       END AS prediction_result,
       p.reasoning
FROM prediction AS p
JOIN app_user AS u ON u.user_id = p.user_id
JOIN game AS g ON g.game_id = p.game_id
JOIN player AS pl ON pl.player_id = p.player_id
LEFT JOIN participation AS played
  ON played.player_id = p.player_id
 AND played.game_id = p.game_id
WHERE p.player_id IS NOT NULL
ORDER BY p.created_at DESC, p.prediction_id DESC;
