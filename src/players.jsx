import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

const TABS = [
  { id: "players", label: "Players & Search" },
  { id: "report", label: "Active Injuries Report" },
  { id: "prediction", label: "Add Prediction" },
  { id: "positions", label: "Player Positions" },
  { id: "game", label: "Game Details" },
  { id: "results", label: "Completed Game Results" },
  { id: "review", label: "Player Prediction Review" },
];

function App() {
  const [activeTab, setActiveTab] = useState("players");
  const tabRefs = useRef({});

  function onTabKeyDown(event, index) {
    let next = null;
    if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    const tab = TABS[next];
    setActiveTab(tab.id);
    tabRefs.current[tab.id]?.focus();
  }

  return (
    <main>
      <header>
        <div className="brand">NBA Applications</div>
      </header>
      <div className="tablist" role="tablist" aria-label="Application sections">
        {TABS.map((tab, index) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[tab.id] = el; }}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" aria-labelledby="tab-players" hidden={activeTab !== "players"}>
        <PlayersPanel />
      </div>
      <div role="tabpanel" aria-labelledby="tab-report" hidden={activeTab !== "report"}>
        <InjuryReport />
      </div>
      <div role="tabpanel" aria-labelledby="tab-prediction" hidden={activeTab !== "prediction"}>
        <PredictionForm />
      </div>
      <div role="tabpanel" aria-labelledby="tab-positions" hidden={activeTab !== "positions"}>
        <PlayerPositions />
      </div>
      <div role="tabpanel" aria-labelledby="tab-game" hidden={activeTab !== "game"}>
        <GameDetails />
      </div>
      <div role="tabpanel" aria-labelledby="tab-results" hidden={activeTab !== "results"}>
        <CompletedGameResults />
      </div>
      <div role="tabpanel" aria-labelledby="tab-review" hidden={activeTab !== "review"}>
        <PlayerPredictionReview />
      </div>
    </main>
  );
}

function PlayersPanel() {
  const [players, setPlayers] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadPlayers() {
      try {
        const query = search ? `?${new URLSearchParams({ q: search })}` : "";
        const response = await fetch(`/api/players${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Players request failed");
        const rows = await response.json();
        if (!controller.signal.aborted) setPlayers(rows);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void loadPlayers();
    return () => controller.abort();
  }, [attempt, search]);

  function retry() {
    setPlayers(null);
    setError(false);
    setAttempt((previous) => previous + 1);
  }

  function submitSearch(event) {
    event.preventDefault();
    setSearch(input.trim());
    retry();
  }

  function clearSearch() {
    setInput("");
    setSearch("");
    retry();
  }

  return (
    <section className="card" aria-labelledby="players-title">
      <h1 id="players-title">Players</h1>
      <form onSubmit={submitSearch}>
        <label htmlFor="player-name">Player name</label>
        <div className="search-controls">
          <input
            id="player-name"
            type="search"
            maxLength={80}
            placeholder="e.g. Andre Williams"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <button type="submit">Search</button>
          <button type="button" onClick={clearSearch}>Clear</button>
        </div>
      </form>
      {error ? (
        <div className="callout callout-err" role="alert">
          <p style={{ margin: 0 }}>Could not load players from MySQL.</p>
          <button type="button" onClick={retry}>Try again</button>
        </div>
      ) : (
        <p className="meta" role="status">
          {players === null && "Loading players…"}
          {players?.length === 0 && (search ? `No players match “${search}”.` : "No players found.")}
          {players?.length > 0 && (
            `${players.length} ${players.length === 1 ? "player" : "players"}${search ? ` matching “${search}”` : ""}`
          )}
        </p>
      )}
      {players?.length > 0 && (
        <div tabIndex={0} role="region" aria-labelledby="players-title" className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th scope="col" className="col-id">Player ID</th>
                <th scope="col">Name</th>
              </tr>
            </thead>
            <tbody>
              {players.map(({ player_id, name }) => (
                <tr key={player_id}><td>{player_id}</td><td>{name}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function InjuryReport() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function runReport() {
    setLoading(true);
    setReport(null);
    setError(false);
    try {
      const response = await fetch("/api/reports/active-injuries");
      if (!response.ok) throw new Error("Report request failed");
      setReport(await response.json());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card" aria-labelledby="injury-report">
      <h2 id="injury-report">Active injuries by team</h2>
      <p className="hint">D4 Query Q8 (R24): 3-table LEFT JOIN with GROUP BY across all 30 teams.</p>
      <button type="button" className="btn-primary" disabled={loading} onClick={runReport}>
        {loading ? "Running…" : "Run report"}
      </button>
      {error && <p className="callout callout-err" role="alert">Could not load the injury report from MySQL.</p>}
      {report && (
        <>
          <p className="meta" role="status">As of {report.reportDate}. {report.teams.length} teams.</p>
          {report.teams.length > 0 && (
            <div tabIndex={0} role="region" aria-labelledby="injury-report" className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th scope="col" className="col-id">Team</th>
                    <th scope="col">Active injuries</th>
                    <th scope="col">Injured players</th>
                    <th scope="col">Severe injuries</th>
                  </tr>
                </thead>
                <tbody>
                  {report.teams.map((team) => (
                    <tr key={team.abbreviation}>
                      <th scope="row">{team.abbreviation}</th>
                      <td>{team.active_injuries}</td>
                      <td>{team.injured_players}</td>
                      <td>{team.severe_injuries}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function PredictionForm() {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [recent, setRecent] = useState([]);

  async function loadRecent() {
    try {
      const response = await fetch("/api/predictions");
      if (response.ok) setRecent(await response.json());
    } catch {
      // Keep previous list if refresh fails
    }
  }

  useEffect(() => {
    void loadRecent();
  }, []);

  async function savePrediction(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const prediction = {
      prediction_id: Number(fields.get("prediction_id")),
      user_id: Number(fields.get("user_id")),
      game_id: Number(fields.get("game_id")),
      winner_team_id: Number(fields.get("winner_team_id")),
      reasoning: fields.get("reasoning"),
    };
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prediction),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.code ? `${result.error} (${result.code})` : result.error);
        return;
      }
      setMessage(`Prediction ${result.prediction_id} saved to MySQL.`);
      void loadRecent();
    } catch {
      setError("Could not confirm the save. Check the prediction ID in MySQL before trying again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card" aria-labelledby="prediction-title" id="add-prediction">
      <h2 id="prediction-title">Add prediction</h2>
      <p className="hint">
        Valid example: User 3 (Jordan), Game 21 (CHI=5 vs MIA=16). Try User 999999 for a foreign-key error, or Winning team 1 for the R19 trigger.
      </p>
      <form onSubmit={savePrediction}>
        <fieldset disabled={saving} aria-label="Winner prediction">
          <div className="prediction-fields">
            {[
              ["prediction_id", "Prediction ID", "e.g. 480101"],
              ["user_id", "User ID", "1–20"],
              ["game_id", "Game ID", "e.g. 21"],
              ["winner_team_id", "Winning team ID", "e.g. 5 (CHI)"],
            ].map(([name, label, placeholder]) => (
              <label key={name}>
                {label}
                <input name={name} type="number" min="1" max="2147483647" placeholder={placeholder} required />
              </label>
            ))}
          </div>
          <label>
            Reason
            <textarea name="reasoning" maxLength={2000} rows={2} placeholder="Short explanation for this pick" required />
          </label>
          <button type="submit">{saving ? "Saving…" : "Save prediction"}</button>
        </fieldset>
      </form>
      {message && <p className="callout callout-ok" role="status">{message}</p>}
      {error && <p className="callout callout-err" role="alert">{error}</p>}
      {recent.length > 0 && (
        <>
          <h3 id="recent-predictions">Recent winner predictions (live from MySQL)</h3>
          <div tabIndex={0} role="region" aria-labelledby="recent-predictions" className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th scope="col" className="col-id">ID</th>
                  <th scope="col">User</th>
                  <th scope="col">Game</th>
                  <th scope="col">Pick</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((row) => (
                  <tr key={row.prediction_id}>
                    <td>{row.prediction_id}</td>
                    <td>{row.user_name}</td>
                    <td>{row.game_id}</td>
                    <td>{row.picked_winner}</td>
                    <td>{row.reasoning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function PlayerPositions() {
  const [playerId, setPlayerId] = useState("11");
  const [positions, setPositions] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function runQuery(event) {
    event.preventDefault();
    setLoading(true);
    setPositions(null);
    setError("");

    try {
      const response = await fetch(
        `/api/players/${encodeURIComponent(playerId)}/positions`
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPositions(data);
    } catch (err) {
      setError(err.message || "Could not load player positions.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>Player Positions</h2>
      <p className="hint">D4 Query Q15: Display the positions assigned to a selected player.</p>
      <form onSubmit={runQuery}>
        <label>
          Player ID
          <input
            type="number"
            min="1"
            value={playerId}
            onChange={(event) => setPlayerId(event.target.value)}
            required
          />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? "Running…" : "Show positions"}
        </button>
      </form>
      {error && <p className="callout callout-err" role="alert">{error}</p>}
      {positions && (
        <>
          {positions.length === 0 ? (
            <p className="meta">No positions found for this player.</p>
          ) : (
            <>
              <p className="meta">{positions[0].player} — Player ID {positions[0].player_id}</p>
              <ul>
                {positions.map((row) => <li key={row.position}>{row.position}</li>)}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

function GameDetails() {
  const [gameId, setGameId] = useState("21");
  const [game, setGame] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function runQuery(event) {
    event.preventDefault();
    setLoading(true);
    setGame(null);
    setError("");

    try {
      const response = await fetch(`/api/games/${encodeURIComponent(gameId)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setGame(data);
    } catch (err) {
      setError(err.message || "Could not load game details.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>Game Details</h2>
      <p className="hint">D4 Query Q16: Display the date, type, status, teams, season, and arena for a game.</p>
      <form onSubmit={runQuery}>
        <label>
          Game ID
          <input
            type="number"
            min="1"
            value={gameId}
            onChange={(event) => setGameId(event.target.value)}
            required
          />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? "Running…" : "Show game"}
        </button>
      </form>
      {error && <p className="callout callout-err" role="alert">{error}</p>}
      {game && (
        <div className="table-wrapper">
          <table>
            <tbody>
              <tr><th>Game ID</th><td>{game.game_id}</td></tr>
              <tr><th>Date</th><td>{new Date(game.scheduled_at).toLocaleString()}</td></tr>
              <tr><th>Game type</th><td>{game.game_type}</td></tr>
              <tr><th>Status</th><td>{game.status}</td></tr>
              <tr><th>Home team</th><td>{game.home_team}</td></tr>
              <tr><th>Away team</th><td>{game.away_team}</td></tr>
              <tr><th>Season</th><td>{game.season}</td></tr>
              <tr><th>Arena</th><td>{game.arena}</td></tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CompletedGameResults() {
  const [games, setGames] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function runQuery() {
    setLoading(true);
    setGames(null);
    setError("");

    try {
      const response = await fetch("/api/reports/completed-games");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setGames(data);
    } catch (err) {
      setError(err.message || "Could not load completed games.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>Completed Game Results</h2>
      <p className="hint">D4 Query Q17: Show final scores and attendance for completed games.</p>
      <button type="button" className="btn-primary" onClick={runQuery} disabled={loading}>
        {loading ? "Running…" : "Load completed games"}
      </button>
      {error && <p className="callout callout-err" role="alert">{error}</p>}
      {games && (
        <>
          <p className="meta">{games.length} completed games found.</p>
          <div tabIndex={0} role="region" aria-label="Completed game results" className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Game ID</th>
                  <th>Date</th>
                  <th>Home</th>
                  <th>Home score</th>
                  <th>Away</th>
                  <th>Away score</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {games.map((game) => (
                  <tr key={game.game_id}>
                    <td>{game.game_id}</td>
                    <td>{new Date(game.scheduled_at).toLocaleDateString()}</td>
                    <td>{game.home_team}</td>
                    <td>{game.home_points}</td>
                    <td>{game.away_team}</td>
                    <td>{game.away_points}</td>
                    <td>{game.attendance ?? "Not recorded"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function PlayerPredictionReview() {
  const [predictions, setPredictions] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function runQuery() {
    setLoading(true);
    setPredictions(null);
    setError("");

    try {
      const response = await fetch("/api/reports/player-predictions");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPredictions(data);
    } catch (err) {
      setError(err.message || "Could not load player prediction reviews.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>Player Prediction Review</h2>
      <p className="hint">D4 Query Q18: Compare predicted player points with actual points when available.</p>
      <button type="button" className="btn-primary" onClick={runQuery} disabled={loading}>
        {loading ? "Running…" : "Review predictions"}
      </button>
      {error && <p className="callout callout-err" role="alert">{error}</p>}
      {predictions && (
        <>
          <p className="meta">{predictions.length} player predictions found.</p>
          <div tabIndex={0} role="region" aria-label="Player prediction review" className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Prediction ID</th>
                  <th>User</th>
                  <th>Game</th>
                  <th>Player</th>
                  <th>Predicted points</th>
                  <th>Actual points</th>
                  <th>Result</th>
                  <th>Reasoning</th>
                </tr>
              </thead>
              <tbody>
                {predictions.map((row) => (
                  <tr key={row.prediction_id}>
                    <td>{row.prediction_id}</td>
                    <td>{row.display_name}</td>
                    <td>{row.game_id}</td>
                    <td>{row.predicted_player}</td>
                    <td>{row.expected_points ?? "—"}</td>
                    <td>{row.actual_points ?? "—"}</td>
                    <td>{row.prediction_result}</td>
                    <td>{row.reasoning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

createRoot(document.getElementById("root")).render(<App />);
