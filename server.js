import express from "express";
import mysql from "mysql2/promise";
import { fileURLToPath } from "node:url";

const app = express();
const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "nba_app",
  connectionLimit: 5,
  connectTimeout: 5000,
});

app.get("/api/players", async (request, response) => {
  response.set("Cache-Control", "no-store");
  const search = request.query.q ?? "";
  if (typeof search !== "string" || search.length > 80) {
    return response.status(400).json({ error: "Enter a single search term of up to 80 characters." });
  }
  const term = search.trim();
  const pattern = term.replace(/[!%_]/g, (character) => `!${character}`);
  try {
    const [players] = term
      ? await pool.execute(
          "SELECT player_id,name FROM player WHERE name LIKE ? ESCAPE '!' ORDER BY name,player_id",
          [`%${pattern}%`],
        )
      : await pool.execute("SELECT player_id,name FROM player ORDER BY name,player_id");
    response.json(players);
  } catch (error) {
    console.error("Players query failed", error.code || "UNKNOWN");
    response.status(503).json({ error: "Could not load players from MySQL." });
  }
});

app.get("/api/reports/active-injuries", async (_request, response) => {
  response.set("Cache-Control", "no-store");
  const reportDate = "2026-11-25";
  try {
    const [teams] = await pool.execute(
      `SELECT t.abbreviation,
              COUNT(i.injury_id) AS active_injuries,
              COUNT(DISTINCT i.player_id) AS injured_players,
              COUNT(CASE WHEN i.severity = 'Severe' THEN 1 END) AS severe_injuries
       FROM team t
       LEFT JOIN team_membership m ON m.team_id = t.team_id
         AND m.start_date <= ? AND (m.end_date IS NULL OR m.end_date >= ?)
       LEFT JOIN injury i ON i.player_id = m.player_id
         AND i.report_date <= ? AND (i.recovery_date IS NULL OR i.recovery_date > ?)
       GROUP BY t.team_id, t.abbreviation
       ORDER BY active_injuries DESC, t.abbreviation`,
      [reportDate, reportDate, reportDate, reportDate],
    );
    response.json({ reportDate, teams });
  } catch (error) {
    console.error("Injury report query failed", error.code || "UNKNOWN");
    response.status(503).json({ error: "Could not load the injury report from MySQL." });
  }
});

app.get("/api/predictions", async (_request, response) => {
  response.set("Cache-Control", "no-store");
  try {
    const [predictions] = await pool.execute(
      `SELECT p.prediction_id, u.display_name AS user_name, p.game_id,
              t.abbreviation AS picked_winner, p.reasoning, p.created_at
       FROM prediction p
       JOIN app_user u ON u.user_id = p.user_id
       LEFT JOIN team t ON t.team_id = p.winner_team_id
       WHERE p.winner_team_id IS NOT NULL
       ORDER BY p.created_at DESC, p.prediction_id DESC
       LIMIT 10`,
    );
    response.json(predictions);
  } catch (error) {
    console.error("Predictions query failed", error.code || "UNKNOWN");
    response.status(503).json({ error: "Could not load predictions from MySQL." });
  }
});

app.post("/api/predictions", express.json({ limit: "16kb" }), async (request, response) => {
  const { prediction_id, user_id, game_id, winner_team_id, reasoning } = request.body ?? {};
  const ids = [prediction_id, user_id, game_id, winner_team_id];
  if (ids.some((id) => !Number.isInteger(id) || id < 1 || id > 2147483647) ||
      typeof reasoning !== "string" || !reasoning.trim() || reasoning.length > 2000) {
    return response.status(400).json({ error: "Enter valid positive IDs and a reason of up to 2,000 characters." });
  }

  try {
    await pool.execute(
      `INSERT INTO prediction (prediction_id, user_id, game_id, winner_team_id, reasoning, created_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [...ids, reasoning.trim()],
    );
    response.status(201).json({ prediction_id });
  } catch (error) {
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return response.status(409).json({
        error: "MySQL rejected the prediction because the user, game, or team ID does not exist.",
        code: error.code,
      });
    }
    if (error.code === "ER_SIGNAL_EXCEPTION" || error.sqlState === "45000") {
      return response.status(409).json({
        error: `MySQL trigger rejected the prediction: ${error.sqlMessage || "constraint violated"}.`,
        code: error.code || "SQLSTATE_45000",
      });
    }
    if (error.code === "ER_DUP_ENTRY") {
      return response.status(409).json({ error: "That prediction ID is already in use.", code: error.code });
    }
    console.error("Prediction insert failed", error.code || "UNKNOWN");
    response.status(503).json({ error: "Could not save the prediction to MySQL." });
  }
});

app.get("/api/players/:playerId/positions", async (request, response) => {
  response.set("Cache-Control", "no-store");
  const playerId = Number(request.params.playerId);

  if (!Number.isInteger(playerId) || playerId < 1) {
    return response.status(400).json({ error: "Enter a valid player ID." });
  }

  try {
    const [positions] = await pool.execute(
      `SELECT p.player_id, p.name AS player, pp.position
       FROM player AS p
       JOIN player_position AS pp ON pp.player_id = p.player_id
       WHERE p.player_id = ?
       ORDER BY pp.position`,
      [playerId],
    );
    response.json(positions);
  } catch (error) {
    console.error("Player positions query failed", error.code || "UNKNOWN");
    response.status(503).json({ error: "Could not load player positions." });
  }
});

app.get("/api/games/:gameId", async (request, response) => {
  response.set("Cache-Control", "no-store");
  const gameId = Number(request.params.gameId);

  if (!Number.isInteger(gameId) || gameId < 1) {
    return response.status(400).json({ error: "Enter a valid game ID." });
  }

  try {
    const [games] = await pool.execute(
      `SELECT g.game_id, g.scheduled_at, g.game_type, g.status,
              home.abbreviation AS home_team,
              away.abbreviation AS away_team,
              s.label AS season,
              a.name AS arena
       FROM game AS g
       JOIN team AS home ON home.team_id = g.home_team_id
       JOIN team AS away ON away.team_id = g.away_team_id
       JOIN season AS s ON s.season_id = g.season_id
       JOIN arena AS a ON a.arena_id = g.arena_id
       WHERE g.game_id = ?`,
      [gameId],
    );

    if (games.length === 0) {
      return response.status(404).json({ error: "No game found with that ID." });
    }

    response.json(games[0]);
  } catch (error) {
    console.error("Game details query failed", error.code || "UNKNOWN");
    response.status(503).json({ error: "Could not load game details." });
  }
});

app.get("/api/reports/completed-games", async (_request, response) => {
  response.set("Cache-Control", "no-store");

  try {
    const [games] = await pool.execute(
      `SELECT g.game_id, g.scheduled_at,
              home.abbreviation AS home_team,
              g.home_points,
              away.abbreviation AS away_team,
              g.away_points,
              g.attendance
       FROM game AS g
       JOIN team AS home ON home.team_id = g.home_team_id
       JOIN team AS away ON away.team_id = g.away_team_id
       WHERE g.status = 'Final'
       ORDER BY g.scheduled_at DESC, g.game_id DESC`,
    );

    response.json(games);
  } catch (error) {
    console.error("Completed games query failed", error.code || "UNKNOWN");
    response.status(503).json({ error: "Could not load completed game results." });
  }
});

app.get("/api/reports/player-predictions", async (_request, response) => {
  response.set("Cache-Control", "no-store");

  try {
    const [predictions] = await pool.execute(
      `SELECT p.prediction_id,
              u.display_name,
              p.created_at,
              g.game_id,
              g.scheduled_at,
              pl.name AS predicted_player,
              p.expected_points,
              CASE WHEN g.status = 'Final' THEN played.points END AS actual_points,
              CASE
                WHEN g.status <> 'Final' THEN 'Pending'
                WHEN played.points IS NULL THEN 'No player stats recorded'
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
       ORDER BY p.created_at DESC, p.prediction_id DESC`,
    );

    response.json(predictions);
  } catch (error) {
    console.error("Player prediction review failed", error.code || "UNKNOWN");
    response.status(503).json({ error: "Could not load player prediction results." });
  }
});

app.use(express.static(fileURLToPath(new URL("./public/", import.meta.url))));
const port = Number(process.env.PORT || 3000);
app.listen(port, "127.0.0.1", () => {
  console.log(`NBA Applications at http://127.0.0.1:${port}`);
});
